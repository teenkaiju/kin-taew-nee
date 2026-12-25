import AuthenticationServices
import CryptoKit
import Security
import SwiftUI

// Sign in with Apple · ไฟล์เดียวกันในแอปลูกค้าและแอปร้านค้า

/// แอปที่ติดตั้งอยู่ใช้ Sign in with Apple ได้ไหม
/// ลงจาก Xcode ด้วยทีมฟรี = ไม่มีสิทธิ์นี้ในไฟล์เซ็นแอป กดแล้วพังทุกครั้ง จึงไม่โชว์ปุ่ม · App Store / TestFlight ไม่มีไฟล์นี้ในแอป = มีสิทธิ์จาก Release.entitlements
enum AppleSignIn {
    static let available: Bool = {
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"), let data = try? Data(contentsOf: url) else { return true }
        return data.range(of: Data("com.apple.developer.applesignin".utf8)) != nil
    }()

    struct Credential {
        let token: String
        /// ใช้ครั้งเดียวภายใน 5 นาที: หลังบ้านแลกเป็นสิทธิ์ไว้ยกเลิกตอนลบบัญชี
        let code: String?
        let nonce: String
        /// Apple ส่งชื่อมาเฉพาะครั้งแรกที่เข้าแอปนี้
        let name: String?
    }
}

struct AppleButton: View {
    let onSignIn: (AppleSignIn.Credential) -> Void
    let onError: (String) -> Void
    @Environment(\.colorScheme) private var scheme
    @State private var nonce = ""

    private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: authShop ? 16 : 27, style: .continuous) }

    var body: some View {
        SignInWithAppleButton(.continue) { req in
            nonce = AppleNonce.random()
            req.requestedScopes = [.fullName, .email]
            req.nonce = AppleNonce.sha256(nonce)
        } onCompletion: { done($0) }
            .signInWithAppleButtonStyle(authShop || scheme == .dark ? .black : .white)
            .frame(height: 54)
            .clipShape(shape)
            .overlay { shape.strokeBorder(Theme.line).allowsHitTesting(false) }
    }

    private func done(_ result: Result<ASAuthorization, Error>) {
        switch result {
        case .success(let auth):
            guard let cred = auth.credential as? ASAuthorizationAppleIDCredential,
                  let data = cred.identityToken, let token = String(data: data, encoding: .utf8) else {
                onError("Apple ไม่ส่งข้อมูลเข้าสู่ระบบกลับมา ลองใหม่")
                return
            }
            let name = cred.fullName.map { PersonNameComponentsFormatter().string(from: $0) }?.trimmingCharacters(in: .whitespaces)
            let code = cred.authorizationCode.flatMap { String(data: $0, encoding: .utf8) }
            onSignIn(.init(token: token, code: code, nonce: nonce, name: (name?.isEmpty ?? true) ? nil : name))
        case .failure(let error):
            if (error as? ASAuthorizationError)?.code == .canceled { return }
            // เครื่องยังไม่ได้เข้า Apple ID ก็ตอบ .unknown
            onError("เข้าด้วย Apple ไม่สำเร็จ เช็กว่าเครื่องนี้เข้า Apple ID แล้วลองใหม่")
        }
    }
}

/// nonce: ส่งค่า sha256 (hex ตัวเล็ก) ให้ Apple และค่าดิบให้เซิร์ฟเวอร์เทียบ
enum AppleNonce {
    static func random(_ length: Int = 32) -> String {
        let chars = Array("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-._")
        var bytes = [UInt8](repeating: 0, count: length)
        if SecRandomCopyBytes(kSecRandomDefault, length, &bytes) != errSecSuccess {
            bytes = (0..<length).map { _ in UInt8.random(in: 0...255) }
        }
        return String(bytes.map { chars[Int($0) % chars.count] })
    }

    static func sha256(_ s: String) -> String {
        SHA256.hash(data: Data(s.utf8)).map { String(format: "%02x", $0) }.joined()
    }
}
