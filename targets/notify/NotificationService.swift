import Foundation
import UserNotifications
import WidgetKit
import ImageIO
import CoreGraphics

/// Reçoit chaque notification push AVANT son affichage (même app fermée).
///
/// - `widget` (dictionnaire) : valeurs recopiées dans l'App Group partagé
///   avec les widgets (dernier « tu me manques », légende de la photo…).
/// - `widget_photo_url` : photo à télécharger, réduire, puis afficher dans le
///   widget « Photo du jour » et en pièce jointe de la notification.
///
/// Quoi qu'il arrive, la notification d'origine est toujours affichée.
final class NotificationService: UNNotificationServiceExtension {
  private static let suite = "group.com.matteo81.fil.widgets"
  /// Seules ces clés peuvent être écrites par une notification.
  private static let allowedKeys: Set<String> = [
    "nudge_message", "nudge_from", "nudge_at",
    "partner_mood_emoji", "partner_mood_label",
  ]

  private static let maxPhotos = 6

  private static func localDay() -> String {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.timeZone = .current
    f.dateFormat = "yyyy-MM-dd"
    return f.string(from: Date())
  }

  private var handler: ((UNNotificationContent) -> Void)?
  private var content: UNMutableNotificationContent?
  private var task: URLSessionDownloadTask?
  private let lock = NSLock()
  private var done = false

  override func didReceive(
    _ request: UNNotificationRequest,
    withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void
  ) {
    handler = contentHandler
    content = request.content.mutableCopy() as? UNMutableNotificationContent

    let data = Self.payload(request.content.userInfo)
    let defaults = UserDefaults(suiteName: Self.suite)
    var touched = false

    if let values = data["widget"] as? [String: Any] {
      for (key, value) in values where Self.allowedKeys.contains(key) {
        if let s = value as? String {
          defaults?.set(s, forKey: key)
          touched = true
        }
      }
    }

    _ = touched
    guard
      let raw = data["widget_photo_url"] as? String,
      let url = URL(string: raw),
      url.scheme == "https"
    else {
      // Dessin, message, « tu me manques »… : les widgets vont chercher
      // eux-mêmes le nouveau contenu (voir Feed dans le widget).
      WidgetCenter.shared.reloadAllTimelines()
      finish()
      return
    }

    let download = URLSession.shared.downloadTask(with: url) { [weak self] file, _, _ in
      guard let self = self else { return }
      if let file = file, let jpeg = Self.thumbnail(at: file, maxPixel: 600) {
        // Photos « widget » du jour : elles s'ajoutent et défilent ; un nouveau
        // jour repart de zéro.
        if let d = defaults {
          let today = Self.localDay()
          let sameDay = d.string(forKey: "wp_day") == today
          let count = sameDay ? d.integer(forKey: "wp_count") : 0
          let total = sameDay ? d.integer(forKey: "wp_total") : 0
          let index = min(count, Self.maxPhotos - 1)
          d.set(jpeg.base64EncodedString(), forKey: "wp_b64_\(index)")
          d.set((data["widget_photo_caption"] as? String) ?? "", forKey: "wp_caption_\(index)")
          if let from = data["widget_photo_from"] as? String { d.set(from, forKey: "wp_from") }
          d.set(min(count + 1, Self.maxPhotos), forKey: "wp_count")
          d.set(max(total, count) + 1, forKey: "wp_total")
          d.set(today, forKey: "wp_day")
          d.set("", forKey: "wp_paths")
        }
        let out = FileManager.default.temporaryDirectory
          .appendingPathComponent(UUID().uuidString + ".jpg")
        if (try? jpeg.write(to: out)) != nil,
           let attachment = try? UNNotificationAttachment(identifier: "photo", url: out, options: nil) {
          self.content?.attachments = [attachment]
        }
      }
      WidgetCenter.shared.reloadAllTimelines()
      self.finish()
    }
    task = download
    download.resume()
  }

  /// iOS coupe l'extension au bout d'~30 s : on affiche la notification telle quelle.
  override func serviceExtensionTimeWillExpire() {
    task?.cancel()
    finish()
  }

  private func finish() {
    lock.lock()
    let already = done
    done = true
    lock.unlock()
    if already { return }
    if let content = content { handler?(content) }
  }

  /// Les données envoyées via Expo arrivent sous la clé « body ».
  private static func payload(_ userInfo: [AnyHashable: Any]) -> [String: Any] {
    if let dict = userInfo["body"] as? [String: Any] { return dict }
    if let text = userInfo["body"] as? String,
       let bytes = text.data(using: .utf8),
       let dict = (try? JSONSerialization.jsonObject(with: bytes)) as? [String: Any] {
      return dict
    }
    var out: [String: Any] = [:]
    for (key, value) in userInfo {
      if let k = key as? String { out[k] = value }
    }
    return out
  }

  /// Réduit l'image sans la charger en entier (l'extension a très peu de mémoire).
  private static func thumbnail(at url: URL, maxPixel: Int) -> Data? {
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: maxPixel,
    ]
    guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else {
      return nil
    }
    let data = NSMutableData()
    guard let dest = CGImageDestinationCreateWithData(
      data as CFMutableData, "public.jpeg" as CFString, 1, nil
    ) else { return nil }
    let props: [CFString: Any] = [kCGImageDestinationLossyCompressionQuality: 0.6]
    CGImageDestinationAddImage(dest, image, props as CFDictionary)
    guard CGImageDestinationFinalize(dest) else { return nil }
    return data as Data
  }
}
