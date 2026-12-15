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

    func post<T: Decodable>(_ path: String, json: [String: Any?] = [:], as type: T.Type = T.self) async throws -> T {
        let clean = json.compactMapValues { $0 }
        return try await send(path, method: "POST", body: try JSONSerialization.data(withJSONObject: clean))
    }

    func delete(_ path: String) async throws {
        let _: EmptyResponse = try await send(path, method: "DELETE", body: nil)
    }

    func put(_ path: String) async throws {
        let _: EmptyResponse = try await send(path, method: "PUT", body: nil)
    }

    /// PUT / PATCH / DELETE พร้อม JSON (ไม่สนคำตอบ)
    func send(_ path: String, method: String, json: [String: Any?]) async throws {
        let clean = json.compactMapValues { $0 }
        let _: EmptyResponse = try await send(path, method: method, body: try JSONSerialization.data(withJSONObject: clean))
    }

    /// GET ที่เซิร์ฟเวอร์อาจยังไม่มี (404 หรือรูปแบบยังไม่ตรง = ยังไม่เปิดใช้ → nil) · ข้อผิดพลาดอื่นโยนต่อ
    func getIfAvailable<T: Decodable>(_ path: String, as type: T.Type = T.self) async throws -> T? {
        do {
            return try await get(path, as: T.self)
        } catch let e as APIError where e.status == 404 || e.code == "decode" {
            return nil
        }
    }

    /// ข้อมูลดิบ (รูป QR ที่ต้องแนบ token)
    func raw(_ path: String) async throws -> (Data, String?) {
        let (data, http) = try await perform { token in
            var req = URLRequest(url: self.url(path))
            if let token { req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
            return req
        }
        guard (200..<300).contains(http.statusCode) else { throw Self.error(http.statusCode, data) }
        return (data, http.value(forHTTPHeaderField: "Content-Type"))
    }

    /// ส่งสลิป: multipart field file (WebP หรือ JPEG) + qr (ข้อความ QR บนสลิป)
    func uploadSlip(orderId: String, image: ImageEncoder.Encoded, qr: String) async throws {
        try await uploadSlip(path: "/orders/\(orderId)/slip", image: image, qr: qr)
    }

    /// ส่งสลิปไปที่ path ใดก็ได้ (เช่น สลิปส่วนเพิ่ม /orders/:id/extras/:eid/slip)
    func uploadSlip(path: String, image: ImageEncoder.Encoded, qr: String) async throws {
        try await upload(path: path, file: image, name: "slip", fields: ["qr": qr])
    }

    /// ส่งรูป (เช่น รูปในแชท /orders/:id/messages/photo)
    func uploadPhoto(path: String, image: ImageEncoder.Encoded) async throws {
        try await upload(path: path, file: image, name: "photo", fields: [:])
    }

    private func upload(path: String, file: ImageEncoder.Encoded, name: String, fields: [String: String]) async throws {
        let boundary = "ktn-\(UUID().uuidString)"
        var body = Data()
        func add(_ s: String) { body.append(s.data(using: .utf8)!) }
        for (k, v) in fields { add("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(k)\"\r\n\r\n\(v)\r\n") }
        add("--\(boundary)\r\nContent-Disposition: form-data; name=\"file\"; filename=\"\(name).\(file.ext)\"\r\nContent-Type: \(file.mime)\r\n\r\n")
        body.append(file.data)
        add("\r\n--\(boundary)--\r\n")
        let (data, http) = try await perform { token in
            var req = URLRequest(url: self.url(path))
            req.httpMethod = "POST"
            req.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
            if let token { req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
            req.httpBody = body
            return req
        }
        guard (200..<300).contains(http.statusCode) else { throw Self.error(http.statusCode, data) }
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
        guard (200..<300).contains(http.statusCode) else { throw Self.error(http.statusCode, data) }
        if T.self == EmptyResponse.self { return EmptyResponse() as! T }
        do {
            return try Self.decoder.decode(T.self, from: data)
        } catch {
            #if DEBUG
            print("decode \(path):", error)
            #endif
            throw APIError(status: http.statusCode, message: "อ่านข้อมูลจากเซิร์ฟเวอร์ไม่ได้", code: "decode", needs: false)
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

extension UIDevice {
    /// ชื่อรุ่นสั้น ๆ สำหรับรายการเครื่อง (≤ 60 ตัวอักษร)
    var deviceLabel: String { String("\(model) · iOS \(systemVersion)".prefix(60)) }
}
