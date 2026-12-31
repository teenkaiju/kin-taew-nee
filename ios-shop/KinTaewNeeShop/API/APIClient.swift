import Foundation
import UIKit

/// ข้อผิดพลาดจาก API: { "error": "ข้อความไทย", "code": "..." }
struct APIError: LocalizedError {
    let status: Int
    let message: String
    let code: String?
    let needs: Bool

    var errorDescription: String? { message }
}

private struct ErrorBody: Decodable {
    let error: String?
    let code: String?
    let ref: String?
    let needs: AnyDecodable?
}

/// ใช้ตรวจว่ามี key อยู่หรือไม่ (ไม่สนค่า)
struct AnyDecodable: Decodable {
    init(from decoder: Decoder) throws {}
}

/// คำตอบล็อกอิน/ต่ออายุ (docs/APP-API.md)
struct TokenPair: Decodable {
    let accessToken: String
    let expiresIn: Int
    let refreshToken: String
    let refreshExpiresIn: Int?
}

struct EmptyResponse: Decodable {}

/// ถือ token และต่ออายุทีละครั้ง (กันต่ออายุซ้อนกันจนโดนนับว่า refresh token ถูกใช้ซ้ำ)
actor TokenManager {
    private var access: String?
    private var accessUntil = Date.distantPast
    private var refreshing: Task<String?, Never>?

    var hasRefreshToken: Bool { Keychain.get("refresh_token") != nil }

    func store(_ pair: TokenPair) {
        access = pair.accessToken
        accessUntil = Date().addingTimeInterval(TimeInterval(pair.expiresIn))
        Keychain.set(pair.refreshToken, for: "refresh_token")
    }

    func clear() {
        access = nil
        accessUntil = .distantPast
        Keychain.set(nil, for: "refresh_token")
    }

    /// access token ที่ยังใช้ได้ (เหลือไม่ถึง 5 นาที = ต่ออายุก่อน) · nil = ยังไม่ล็อกอิน
    func validAccessToken() async -> String? {
        if let access, accessUntil.timeIntervalSinceNow > 300 { return access }
        guard hasRefreshToken else { return nil }
        return await refresh()
    }

    /// ต่ออายุครั้งเดียวต่อช่วง ถ้ามีคนขออยู่แล้วให้รอผลเดียวกัน
    func refresh() async -> String? {
        if let refreshing { return await refreshing.value }
        let task = Task<String?, Never> { await self.doRefresh() }
        refreshing = task
        let result = await task.value
        refreshing = nil
        return result
    }

    private func doRefresh() async -> String? {
        guard let token = Keychain.get("refresh_token") else { return nil }
        var req = URLRequest(url: Config.apiBase.appendingPathComponent("auth/app/refresh"))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["refresh_token": token])
        guard let (data, res) = try? await URLSession.shared.data(for: req), let http = res as? HTTPURLResponse else {
            return access // เน็ตสะดุด: ใช้ตัวเดิมไปก่อน
        }
        if http.statusCode == 200, let pair = try? APIClient.decoder.decode(TokenPair.self, from: data) {
            store(pair)
            return pair.accessToken
        }
        if http.statusCode == 409 { return access } // refresh_in_progress → ใช้ token ล่าสุด
        clear() // invalid_grant / reused / suspended → ต้องล็อกอินใหม่
        return nil
    }
}

/// ตัวเรียก API กลาง (ตัวเดียวกับเว็บ) · แนบ Bearer ให้เอง · โดน 401 invalid_token = ต่ออายุแล้วลองใหม่ 1 ครั้ง
final class APIClient {
    static let shared = APIClient()
    let tokens = TokenManager()

    static let decoder: JSONDecoder = {
        let d = JSONDecoder()
        d.keyDecodingStrategy = .convertFromSnakeCase
        return d
    }()

    func get<T: Decodable>(_ path: String, as type: T.Type = T.self) async throws -> T {
        try await send(path, method: "GET", body: nil)
    }

    /// POST / PATCH / PUT / DELETE พร้อม JSON · ใส่ NSNull() เมื่อต้องการส่งค่า null จริง (ค่า nil = ไม่ส่งช่องนั้น)
    @discardableResult
    func call<T: Decodable>(_ method: String, _ path: String, _ json: [String: Any?] = [:], as type: T.Type = T.self) async throws -> T {
        let clean = json.compactMapValues { $0 }
        return try await send(path, method: method, body: try JSONSerialization.data(withJSONObject: clean))
    }

    func post<T: Decodable>(_ path: String, json: [String: Any?] = [:], as type: T.Type = T.self) async throws -> T {
        try await call("POST", path, json)
    }

    /// ส่งคำสั่งโดยไม่สนคำตอบ
    func delete(_ path: String) async throws { try await run("DELETE", path) }

    func run(_ method: String, _ path: String, _ json: [String: Any?] = [:]) async throws {
        let _: EmptyResponse = try await call(method, path, json)
    }

    /// ข้อมูลดิบ (รูปสลิป รูปแชท QR ที่ต้องแนบ token)
    func raw(_ path: String) async throws -> (Data, String?) {
        let (data, http) = try await perform { token in
            var req = URLRequest(url: self.url(path))
            if let token { req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
            return req
        }
        guard (200..<300).contains(http.statusCode) else { throw Self.error(http.statusCode, data) }
        return (data, http.value(forHTTPHeaderField: "Content-Type"))
    }

    /// อัปโหลดรูป: multipart field file (+ thumb รูปเล็ก + ช่องข้อความ เช่น qr)
    @discardableResult
    func upload<T: Decodable>(_ path: String, file: ImageEncoder.Encoded, thumb: ImageEncoder.Encoded? = nil, fields: [String: String] = [:], as type: T.Type = T.self) async throws -> T {
        let boundary = "ktn-\(UUID().uuidString)"
        var body = Data()
        func add(_ s: String) { body.append(s.data(using: .utf8)!) }
        for (k, v) in fields { add("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(k)\"\r\n\r\n\(v)\r\n") }
        func part(_ name: String, _ f: ImageEncoder.Encoded) {
            add("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(name)\"; filename=\"\(name).\(f.ext)\"\r\nContent-Type: \(f.mime)\r\n\r\n")
            body.append(f.data)
            add("\r\n")
        }
        part("file", file)
        if let thumb { part("thumb", thumb) }
        add("--\(boundary)--\r\n")
        let payload = body
        let (data, http) = try await perform { token in
            var req = URLRequest(url: self.url(path))
            req.httpMethod = "POST"
            req.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
            if let token { req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
            req.httpBody = payload
            return req
        }
        return try Self.decode(http.statusCode, data, path)
    }

    // MARK: - ส่งข้อความแชท

    /// key = รหัสที่แอปตั้งให้ข้อความ · attempt = ครั้งที่ลอง · เซิร์ฟเวอร์ใช้กันข้อความซ้ำ (worker/lib/send-once.ts)
    func say(_ path: String, _ json: [String: Any?], key: String, attempt: Int) async throws -> Said {
        let body = try JSONSerialization.data(withJSONObject: json.compactMapValues { $0 })
        return try await chat(path, type: "application/json", body: body, key: key, attempt: attempt, timeout: 15)
    }

    func sayPhoto(_ path: String, _ photo: ImageEncoder.ChatPhoto, key: String, attempt: Int) async throws -> Said {
        let boundary = "ktn-\(UUID().uuidString)"
        var body = Data()
        func add(_ s: String) { body.append(Data(s.utf8)) }
        for (k, v) in photo.fields { add("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(k)\"\r\n\r\n\(v)\r\n") }
        for (name, f) in [("file", photo.file), ("thumb", photo.thumb)] {
            add("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(name)\"; filename=\"\(name).\(f.ext)\"\r\nContent-Type: \(f.mime)\r\n\r\n")
            body.append(f.data)
            add("\r\n")
        }
        add("--\(boundary)--\r\n")
        return try await chat(path, type: "multipart/form-data; boundary=\(boundary)", body: body, key: key, attempt: attempt, timeout: 60)
    }

    private func chat(_ path: String, type: String, body: Data, key: String, attempt: Int, timeout: TimeInterval) async throws -> Said {
        let (data, http) = try await perform { token in
            var req = URLRequest(url: self.url(path), timeoutInterval: timeout)
            req.httpMethod = "POST"
            req.setValue(type, forHTTPHeaderField: "Content-Type")
            req.setValue(key, forHTTPHeaderField: "X-Send-Id")
            req.setValue(String(attempt), forHTTPHeaderField: "X-Send-Try")
            if let token { req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
            req.httpBody = body
            return req
        }
        return try Self.decode(http.statusCode, data, path)
    }

    // MARK: - ภายใน

    private func url(_ path: String) -> URL {
        URL(string: Config.apiBase.absoluteString + path)!
    }

    private func send<T: Decodable>(_ path: String, method: String, body: Data?) async throws -> T {
        let (data, http) = try await perform { token in
            var req = URLRequest(url: self.url(path))
            req.httpMethod = method
            req.setValue("application/json", forHTTPHeaderField: "Accept")
            if let body {
                req.httpBody = body
                req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            }
            if let token { req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
            return req
        }
        return try Self.decode(http.statusCode, data, path)
    }

    private static func decode<T: Decodable>(_ status: Int, _ data: Data, _ path: String) throws -> T {
        guard (200..<300).contains(status) else { throw error(status, data) }
        if T.self == EmptyResponse.self { return EmptyResponse() as! T }
        do {
            return try decoder.decode(T.self, from: data)
        } catch {
            #if DEBUG
            print("KTN-DECODE \(path):", error)
            NSLog("KTN-DECODE %@: %@", path, String(describing: error))
            #endif
            throw APIError(status: status, message: "อ่านข้อมูลจากเซิร์ฟเวอร์ไม่ได้ ลองอัปเดตแอป", code: "decode", needs: false)
        }
    }

    private func perform(_ build: (String?) -> URLRequest) async throws -> (Data, HTTPURLResponse) {
        let token = await tokens.validAccessToken()
        let (data, res) = try await URLSession.shared.data(for: build(token))
        guard let http = res as? HTTPURLResponse else { throw APIError(status: 0, message: "เชื่อมต่อไม่ได้", code: nil, needs: false) }
        if http.statusCode == 401, token != nil, Self.code(data) == "invalid_token", let fresh = await tokens.refresh() {
            let (data2, res2) = try await URLSession.shared.data(for: build(fresh))
            if let http2 = res2 as? HTTPURLResponse { return (data2, http2) }
        }
        return (data, http)
    }

    private static func code(_ data: Data) -> String? {
        (try? decoder.decode(ErrorBody.self, from: data))?.code
    }

    static func error(_ status: Int, _ data: Data) -> APIError {
        let body = try? decoder.decode(ErrorBody.self, from: data)
        var message = body?.error ?? "เกิดข้อผิดพลาด (\(status))"
        if let ref = body?.ref { message += " · รหัสอ้างอิง \(ref)" }
        return APIError(status: status, message: message, code: body?.code, needs: body?.needs != nil)
    }
}

/// ข้อความที่แสดงให้ร้านเห็น · nil = ไม่ต้องแสดง (หน้าปิดไปแล้ว คำขอถูกยกเลิก)
func userMessage(_ error: Error) -> String? {
    if error is CancellationError { return nil }
    if let u = error as? URLError {
        if u.code == .cancelled { return nil }
        return "ต่ออินเทอร์เน็ตไม่ได้ ตรวจสอบเน็ตแล้วลองใหม่"
    }
    return error.localizedDescription
}

extension UIDevice {
    /// ชื่อรุ่นสั้น ๆ สำหรับรายการเครื่อง (≤ 60 ตัวอักษร)
    var deviceLabel: String { String("\(model) · iOS \(systemVersion)".prefix(60)) }
}

/// ส่ง null จริงเมื่อไม่มีค่า (เช่น เลิกมอบพนักงานส่ง · โปรไม่มีวันหมด)
func orNull(_ v: Any?) -> Any { v ?? NSNull() }
