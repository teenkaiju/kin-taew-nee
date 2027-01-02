import Foundation
import UIKit

/// ข้อผิดพลาดจาก API: { "error": "ข้อความไทย", "code": "..." }
struct APIError: LocalizedError {
    let status: Int
    let message: String
    let code: String?
    let needs: Bool

    /// ข้อความเดียวกับเว็บ (src/lib/api.ts OFFLINE)
    static let offline = "ต่ออินเทอร์เน็ตไม่ได้ ตรวจสอบเน็ตแล้วลองใหม่"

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

    // MARK: - คำตอบล่าสุด (เปิดหน้าเดิมซ้ำเห็นของทันที แล้วค่อยโหลดของใหม่มาแทน)

    private let recent = RecentResponses()

    /// คำตอบล่าสุดของ GET นี้ที่โหลดผ่าน `fetch` ในรอบการเปิดแอปนี้ · ไม่มี = nil
    func last<T: Decodable>(_ path: String, as type: T.Type = T.self) -> T? {
        if let value = recent.value(path) as? T { return value }
        guard let data = recent.kept(path), let value = try? Self.decoder.decode(T.self, from: data) else { return nil }
        recent.set(path, value, kept: true)
        return value
    }

    /// GET แล้วจำคำตอบไว้ให้ `last` · keep = เก็บลงเครื่องด้วย (เฉพาะข้อมูลสาธารณะ เช่น รายการร้าน) ให้เปิดแอปครั้งหน้าเห็นทันที
    func fetch<T: Decodable>(_ path: String, as type: T.Type = T.self, keep: Bool = false) async throws -> T {
        let data = try await sendRaw(path, method: "GET", body: nil).0
        let value: T = try decode(path, data)
        recent.set(path, value, kept: keep)
        if keep { recent.keep(path, data) }
        return value
    }

    /// ออกจากระบบ/ลบบัญชี: ลืมคำตอบทั้งหมด
    func forgetRecent() { recent.clear() }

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

    /// ส่งสลิป: multipart field file (WebP หรือ JPEG) + qr (ข้อความ QR บนสลิป) · path เช่น /orders/:id/slip, /orders/:id/extras/:eid/slip
    /// text = ตัวหนังสือที่เครื่องอ่านได้จากรูป (SlipReader.readText)
    func uploadSlip(path: String, image: ImageEncoder.Encoded, qr: String, text: String? = nil) async throws {
        var fields = ["qr": qr]
        if let text { fields["text"] = text }
        try await upload(path: path, file: image, name: "slip", fields: fields)
    }

    /// ส่งรูป (เช่น รูปในแชท /orders/:id/messages/photo)
    func uploadPhoto(path: String, image: ImageEncoder.ChatPhoto) async throws {
        try await upload(path: path, file: image.file, thumb: image.thumb, name: "photo", fields: image.fields)
    }

    private func upload(path: String, file: ImageEncoder.Encoded, thumb: ImageEncoder.Encoded? = nil, name: String, fields: [String: String]) async throws {
        let boundary = "ktn-\(UUID().uuidString)"
        var body = Data()
        func add(_ s: String) { body.append(s.data(using: .utf8)!) }
        for (k, v) in fields { add("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(k)\"\r\n\r\n\(v)\r\n") }
        func part(_ field: String, _ f: ImageEncoder.Encoded) {
            add("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(field)\"; filename=\"\(name).\(f.ext)\"\r\nContent-Type: \(f.mime)\r\n\r\n")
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
        guard (200..<300).contains(http.statusCode) else { throw Self.error(http.statusCode, data) }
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
        guard (200..<300).contains(http.statusCode) else { throw Self.error(http.statusCode, data) }
        return try decode(path, data)
    }

    // MARK: - ภายใน

    private func url(_ path: String) -> URL {
        URL(string: Config.apiBase.absoluteString + path)!
    }

    private func send<T: Decodable>(_ path: String, method: String, body: Data?) async throws -> T {
        try decode(path, try await sendRaw(path, method: method, body: body).0)
    }

    private func sendRaw(_ path: String, method: String, body: Data?) async throws -> (Data, HTTPURLResponse) {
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
        return (data, http)
    }

    private func decode<T: Decodable>(_ path: String, _ data: Data) throws -> T {
        if T.self == EmptyResponse.self { return EmptyResponse() as! T }
        do {
            return try Self.decoder.decode(T.self, from: data)
        } catch {
            #if DEBUG
            print("decode \(path):", error)
            #endif
            throw APIError(status: 200, message: "อ่านข้อมูลจากเซิร์ฟเวอร์ไม่ได้", code: "decode", needs: false)
        }
    }

    /// เน็ตหลุดหรือช้าเกิน: ข้อความไทยเดียวกันทุกหน้า (ยกเลิกเองไม่นับ)
    private func reach(_ req: URLRequest) async throws -> (Data, URLResponse) {
        do { return try await URLSession.shared.data(for: req) } catch let e as URLError where e.code != .cancelled {
            throw APIError(status: 0, message: APIError.offline, code: "offline", needs: false)
        }
    }

    private func perform(_ build: (String?) -> URLRequest) async throws -> (Data, HTTPURLResponse) {
        let token = await tokens.validAccessToken()
        let (data, res) = try await reach(build(token))
        guard let http = res as? HTTPURLResponse else { throw APIError(status: 0, message: "เชื่อมต่อไม่ได้", code: nil, needs: false) }
        if http.statusCode == 401, token != nil, Self.code(data) == "invalid_token", let fresh = await tokens.refresh() {
            let (data2, res2) = try await reach(build(fresh))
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

/// คำตอบ GET ล่าสุดตาม path · ค่าที่ถอดแล้วอยู่ในหน่วยความจำ 30 นาที (สูงสุด 60 รายการ) · ตัวที่ keep เก็บเป็นไฟล์ใน Caches ด้วย ใช้ได้ 24 ชม.
private final class RecentResponses: @unchecked Sendable {
    private let lock = NSLock()
    private var values: [String: (value: Any, until: Date)] = [:]
    private let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("ktn-recent", isDirectory: true)
    private static let keptAge: TimeInterval = 24 * 3600
    private static let memoryAge: TimeInterval = 30 * 60

    func value(_ path: String) -> Any? {
        lock.withLock { values[path].flatMap { $0.until > Date() ? $0.value : nil } }
    }

    func set(_ path: String, _ value: Any, kept: Bool) {
        lock.withLock {
            if values.count >= 60 { values.removeAll() }
            values[path] = (value, Date().addingTimeInterval(kept ? Self.keptAge : Self.memoryAge))
        }
    }

    func kept(_ path: String) -> Data? {
        let file = fileURL(path)
        guard let at = (try? file.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate,
              -at.timeIntervalSinceNow < Self.keptAge else { return nil }
        return try? Data(contentsOf: file)
    }

    func keep(_ path: String, _ data: Data) {
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try? data.write(to: fileURL(path), options: .atomic)
    }

    func clear() {
        lock.withLock { values.removeAll() }
        try? FileManager.default.removeItem(at: dir)
    }

    private func fileURL(_ path: String) -> URL {
        dir.appendingPathComponent(path.replacingOccurrences(of: "/", with: "_") + ".json")
    }
}

extension UIDevice {
    /// ชื่อรุ่นสั้น ๆ สำหรับรายการเครื่อง (≤ 60 ตัวอักษร)
    var deviceLabel: String { String("\(model) · iOS \(systemVersion)".prefix(60)) }
}
