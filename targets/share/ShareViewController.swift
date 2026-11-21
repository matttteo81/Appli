import SwiftUI
import UIKit
import UniformTypeIdentifiers
import WidgetKit

/// « Envoyer à Fil » : apparaît dans le menu Partager de toutes les apps
/// (Spotify, Apple Music, Deezer, YouTube Music…). Le lien du morceau part
/// vers le serveur de Fil, qui retrouve titre, artiste et pochette et
/// prévient ta moitié.
///
/// L'extension n'a pas de session Supabase : elle utilise la clé personnelle
/// rangée par l'app dans l'App Group (la même que celle des widgets).
final class ShareViewController: UIViewController {
  private let model = ShareModel()

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .clear
    model.close = { [weak self] in
      self?.extensionContext?.completeRequest(returningItems: nil, completionHandler: nil)
    }
    let host = UIHostingController(rootView: ShareSheet(model: model))
    host.view.backgroundColor = .clear
    addChild(host)
    host.view.frame = view.bounds
    host.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    view.addSubview(host.view)
    host.didMove(toParent: self)

    let items = (extensionContext?.inputItems as? [NSExtensionItem]) ?? []
    model.load(items.flatMap { $0.attachments ?? [] })
  }
}

// MARK: - Modèle

final class ShareModel: ObservableObject {
  enum Phase { case loading, ready, sending, sent, failed(String) }

  private static let suite = "group.com.matteo81.fil.widgets"

  @Published var phase: Phase = .loading
  @Published var link: String = ""
  @Published var note: String = ""
  var close: () -> Void = {}

  var partnerName: String {
    let d = UserDefaults(suiteName: Self.suite)
    let n = d?.string(forKey: "partner_name") ?? d?.string(forKey: "wp_from") ?? ""
    return n.isEmpty ? L.t("partner") : n
  }

  /// Cherche un lien dans ce qui est partagé (URL, ou texte qui en contient une).
  func load(_ providers: [NSItemProvider]) {
    let urlType = UTType.url.identifier
    let textType = UTType.plainText.identifier
    if let p = providers.first(where: { $0.hasItemConformingToTypeIdentifier(urlType) }) {
      p.loadItem(forTypeIdentifier: urlType, options: nil) { [weak self] item, _ in
        let s = (item as? URL)?.absoluteString ?? (item as? String) ?? ""
        self?.found(s)
      }
    } else if let p = providers.first(where: { $0.hasItemConformingToTypeIdentifier(textType) }) {
      p.loadItem(forTypeIdentifier: textType, options: nil) { [weak self] item, _ in
        self?.found((item as? String) ?? "")
      }
    } else {
      found("")
    }
  }

  private func found(_ text: String) {
    DispatchQueue.main.async {
      self.link = text.trimmingCharacters(in: .whitespacesAndNewlines)
      self.phase = self.link.contains("http") ? .ready : .failed(L.t("noLink"))
    }
  }

  func send() {
    let d = UserDefaults(suiteName: Self.suite)
    guard
      let token = d?.string(forKey: "feed_token"), !token.isEmpty,
      let raw = d?.string(forKey: "feed_url"), let url = URL(string: raw)
    else {
      phase = .failed(L.t("openAppFirst"))
      return
    }
    phase = .sending
    var req = URLRequest(url: url)
    req.httpMethod = "POST"
    req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    req.timeoutInterval = 20
    req.httpBody = try? JSONSerialization.data(withJSONObject: [
      "action": "share", "t": token, "url": link,
      "note": note.trimmingCharacters(in: .whitespacesAndNewlines),
    ])
    URLSession.shared.dataTask(with: req) { [weak self] data, response, _ in
      let code = (response as? HTTPURLResponse)?.statusCode ?? 0
      let obj = data.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
      DispatchQueue.main.async {
        guard let self = self else { return }
        if code == 200 {
          self.phase = .sent
          DispatchQueue.main.asyncAfter(deadline: .now() + 1.1) { self.close() }
        } else if code == 422 {
          self.phase = .failed(L.t("notSong"))
        } else if code == 401 {
          self.phase = .failed(L.t("openAppFirst"))
        } else {
          _ = obj
          self.phase = .failed(L.t("network"))
        }
      }
    }.resume()
  }
}

// MARK: - Interface

private let ambre = Color(red: 0.949, green: 0.651, blue: 0.353)
private let encre = Color(red: 0.106, green: 0.106, blue: 0.227)
private let creme = Color(red: 0.984, green: 0.965, blue: 0.937)

struct ShareSheet: View {
  @ObservedObject var model: ShareModel

  var body: some View {
    ZStack(alignment: .bottom) {
      Color.black.opacity(0.35).ignoresSafeArea()
        .onTapGesture { model.close() }
      VStack(spacing: 14) {
        Capsule().fill(encre.opacity(0.15)).frame(width: 40, height: 5)
        Text("🎧 " + L.t("sendTo").replacingOccurrences(of: "%@", with: model.partnerName))
          .font(.system(size: 19, weight: .bold, design: .rounded))
          .foregroundStyle(encre)
          .multilineTextAlignment(.center)
        content
      }
      .padding(20)
      .padding(.bottom, 12)
      .frame(maxWidth: .infinity)
      .background(
        RoundedRectangle(cornerRadius: 26, style: .continuous).fill(creme).ignoresSafeArea(edges: .bottom)
      )
    }
  }

  @ViewBuilder
  var content: some View {
    switch model.phase {
    case .loading:
      ProgressView().padding()
    case .ready, .sending:
      let sending: Bool = { if case .sending = model.phase { return true } else { return false } }()
      Text(model.link)
        .font(.system(size: 13))
        .foregroundStyle(encre.opacity(0.55))
        .lineLimit(2)
        .multilineTextAlignment(.center)
      TextField(L.t("notePlaceholder"), text: $model.note)
        .padding(12)
        .background(RoundedRectangle(cornerRadius: 14).fill(Color.white))
        .foregroundStyle(encre)
        .submitLabel(.send)
        .onSubmit { model.send() }
      HStack(spacing: 10) {
        Button(L.t("cancel")) { model.close() }
          .font(.system(size: 16, weight: .semibold))
          .foregroundStyle(encre.opacity(0.7))
          .frame(maxWidth: .infinity, minHeight: 48)
          .background(RoundedRectangle(cornerRadius: 14).stroke(encre.opacity(0.15)))
        Button {
          model.send()
        } label: {
          Group {
            if sending { ProgressView().tint(encre) } else { Text(L.t("send")) }
          }
          .font(.system(size: 16, weight: .bold))
          .foregroundStyle(encre)
          .frame(maxWidth: .infinity, minHeight: 48)
          .background(RoundedRectangle(cornerRadius: 14).fill(ambre))
        }
        .disabled(sending)
      }
    case .sent:
      Text("💛").font(.system(size: 44))
      Text(L.t("sent")).font(.system(size: 16, weight: .semibold)).foregroundStyle(encre)
    case .failed(let message):
      Text(message)
        .font(.system(size: 15))
        .foregroundStyle(encre.opacity(0.8))
        .multilineTextAlignment(.center)
      Button(L.t("close")) { model.close() }
        .font(.system(size: 16, weight: .bold))
        .foregroundStyle(encre)
        .frame(maxWidth: .infinity, minHeight: 48)
        .background(RoundedRectangle(cornerRadius: 14).fill(ambre))
    }
  }
}

// MARK: - Textes (langue du téléphone)

enum L {
  static func t(_ key: String) -> String {
    let lang = Locale.preferredLanguages.first.map { String($0.prefix(2)) } ?? "en"
    return (strings[lang] ?? strings["en"]!)[key] ?? strings["en"]![key] ?? key
  }

  static let strings: [String: [String: String]] = ShareStrings.all
}
