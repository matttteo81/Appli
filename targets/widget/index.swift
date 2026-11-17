import WidgetKit
import SwiftUI
import UIKit

// MARK: - Données partagées (App Group écrit par l'app React Native)

enum Shared {
  static let suite = "group.com.matteo81.fil.widgets"
  static var defaults: UserDefaults? { UserDefaults(suiteName: suite) }
  static func str(_ key: String) -> String? {
    guard let v = defaults?.string(forKey: key), !v.isEmpty else { return nil }
    return v
  }
  static func int(_ key: String) -> Int { defaults?.integer(forKey: key) ?? 0 }
}

func parseDay(_ s: String?) -> Date? {
  guard let s = s else { return nil }
  let f = DateFormatter()
  f.calendar = Calendar(identifier: .gregorian)
  f.locale = Locale(identifier: "en_US_POSIX")
  f.timeZone = .current
  f.dateFormat = "yyyy-MM-dd"
  return f.date(from: s)
}

func daysBetween(_ from: Date, _ to: Date) -> Int {
  let cal = Calendar.current
  return cal.dateComponents([.day], from: cal.startOfDay(for: from), to: cal.startOfDay(for: to)).day ?? 0
}

// MARK: - Palette

extension Color {
  static let filEncre = Color(red: 0.106, green: 0.106, blue: 0.227)
  static let filPrune = Color(red: 0.290, green: 0.231, blue: 0.420)
  static let filAmbre = Color(red: 0.949, green: 0.651, blue: 0.353)
  static let filCorail = Color(red: 0.937, green: 0.549, blue: 0.486)
  static let filCreme = Color(red: 0.984, green: 0.965, blue: 0.937)
}

// MARK: - Timeline (une entrée par jour → se met à jour tout seul chaque jour)

struct DayEntry: TimelineEntry {
  let date: Date
}

struct FilProvider: TimelineProvider {
  func placeholder(in context: Context) -> DayEntry { DayEntry(date: Date()) }
  func getSnapshot(in context: Context, completion: @escaping (DayEntry) -> Void) {
    completion(DayEntry(date: Date()))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<DayEntry>) -> Void) {
    let cal = Calendar.current
    let start = cal.startOfDay(for: Date())
    var entries: [DayEntry] = []
    for offset in 0..<14 {
      if let d = cal.date(byAdding: .day, value: offset, to: start) {
        entries.append(DayEntry(date: d))
      }
    }
    completion(Timeline(entries: entries, policy: .atEnd))
  }
}

// MARK: - Widget « Compte à rebours »

struct CountdownView: View {
  var entry: DayEntry
  var body: some View {
    let label = Shared.str("reunion_label") ?? "Retrouvailles"
    let target = parseDay(Shared.str("reunion_date"))
    VStack(spacing: 4) {
      Text("💛 \(label)")
        .font(.system(size: 13, weight: .semibold))
        .foregroundStyle(Color.filCreme.opacity(0.85))
        .lineLimit(1)
      if let target = target {
        let d = daysBetween(entry.date, target)
        if d > 0 {
          Text("\(d)")
            .font(.system(size: 44, weight: .bold, design: .rounded))
            .foregroundStyle(Color.filAmbre)
          Text(d == 1 ? "jour" : "jours")
            .font(.system(size: 14, weight: .medium))
            .foregroundStyle(Color.filCreme.opacity(0.8))
        } else if d == 0 {
          Text("C'est aujourd'hui !")
            .font(.system(size: 18, weight: .bold))
            .foregroundStyle(Color.filAmbre)
            .multilineTextAlignment(.center)
        } else {
          Text("💞")
            .font(.system(size: 40))
        }
      } else {
        Text("Ajoute une date dans Fil")
          .font(.system(size: 13))
          .foregroundStyle(Color.filCreme.opacity(0.7))
          .multilineTextAlignment(.center)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .containerBackground(for: .widget) {
      LinearGradient(colors: [Color.filPrune, Color.filEncre], startPoint: .top, endPoint: .bottom)
    }
  }
}

struct CountdownWidget: Widget {
  let kind = "FilCountdown"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: FilProvider()) { entry in
      CountdownView(entry: entry)
    }
    .configurationDisplayName("Compte à rebours")
    .description("Les jours avant vos retrouvailles.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}

// MARK: - Widget « Jours ensemble »

struct TogetherView: View {
  var entry: DayEntry
  var body: some View {
    let since = parseDay(Shared.str("together_since"))
    let streak = Shared.int("streak")
    VStack(spacing: 4) {
      Text("💞 Ensemble depuis")
        .font(.system(size: 13, weight: .semibold))
        .foregroundStyle(Color.filCreme.opacity(0.85))
        .lineLimit(1)
      if let since = since {
        let d = max(0, daysBetween(since, entry.date))
        Text("\(d)")
          .font(.system(size: 44, weight: .bold, design: .rounded))
          .foregroundStyle(Color.filCreme)
        Text(d == 1 ? "jour" : "jours")
          .font(.system(size: 14, weight: .medium))
          .foregroundStyle(Color.filCreme.opacity(0.8))
      } else {
        Text("Réglez votre date dans Fil")
          .font(.system(size: 13))
          .foregroundStyle(Color.filCreme.opacity(0.7))
          .multilineTextAlignment(.center)
      }
      if streak > 0 {
        Text("🔥 \(streak) j. d'affilée")
          .font(.system(size: 12, weight: .semibold))
          .foregroundStyle(Color.filAmbre)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .containerBackground(for: .widget) {
      LinearGradient(colors: [Color.filCorail, Color.filPrune], startPoint: .topLeading, endPoint: .bottomTrailing)
    }
  }
}

struct TogetherWidget: Widget {
  let kind = "FilTogether"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: FilProvider()) { entry in
      TogetherView(entry: entry)
    }
    .configurationDisplayName("Jours ensemble")
    .description("Depuis combien de temps vous êtes ensemble, et votre série 🔥.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}

// MARK: - Timeline « à la minute » (pour l'heure du partenaire)

struct MinuteProvider: TimelineProvider {
  func placeholder(in context: Context) -> DayEntry { DayEntry(date: Date()) }
  func getSnapshot(in context: Context, completion: @escaping (DayEntry) -> Void) {
    completion(DayEntry(date: Date()))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<DayEntry>) -> Void) {
    let cal = Calendar.current
    let now = Date()
    let start = cal.date(bySetting: .second, value: 0, of: now) ?? now
    var entries: [DayEntry] = []
    for m in 0..<60 {
      if let d = cal.date(byAdding: .minute, value: m, to: start) {
        entries.append(DayEntry(date: d))
      }
    }
    completion(Timeline(entries: entries, policy: .atEnd))
  }
}

// MARK: - Widget « Partenaire » (heure locale + météo + ville)

struct PartnerView: View {
  var entry: DayEntry
  var body: some View {
    let name = Shared.str("partner_name") ?? "Ta moitié"
    let city = Shared.str("partner_city")
    let tzId = Shared.str("partner_timezone")
    let wEmoji = Shared.str("partner_weather_emoji")
    let temp = Shared.str("partner_temp")

    let timeStr: String = {
      let f = DateFormatter()
      f.dateFormat = "HH:mm"
      if let tzId = tzId, let tz = TimeZone(identifier: tzId) { f.timeZone = tz }
      return f.string(from: entry.date)
    }()

    VStack(spacing: 3) {
      Text(name)
        .font(.system(size: 13, weight: .semibold))
        .foregroundStyle(Color.filCreme.opacity(0.9))
        .lineLimit(1)
      Text(timeStr)
        .font(.system(size: 40, weight: .bold, design: .rounded))
        .foregroundStyle(Color.filCreme)
      if let city = city {
        Text(city)
          .font(.system(size: 12))
          .foregroundStyle(Color.filCreme.opacity(0.8))
          .lineLimit(1)
      }
      if let wEmoji = wEmoji {
        Text("\(wEmoji) \(temp ?? "")°")
          .font(.system(size: 13, weight: .medium))
          .foregroundStyle(Color.filAmbre)
          .lineLimit(1)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .containerBackground(for: .widget) {
      LinearGradient(colors: [Color.filPrune, Color.filEncre], startPoint: .topLeading, endPoint: .bottomTrailing)
    }
  }
}

struct PartnerWidget: Widget {
  let kind = "FilPartner"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: MinuteProvider()) { entry in
      PartnerView(entry: entry)
    }
    .configurationDisplayName("Ta moitié")
    .description("L'heure locale, la météo et la ville de ta moitié.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}

// MARK: - Widget « Humeur du partenaire »

struct MoodView: View {
  var entry: DayEntry
  var body: some View {
    let name = Shared.str("partner_name") ?? "Ta moitié"
    let emoji = Shared.str("partner_mood_emoji") ?? "🌙"
    let label = Shared.str("partner_mood_label") ?? "En attente…"
    VStack(spacing: 6) {
      Text(emoji)
        .font(.system(size: 48))
      Text(label)
        .font(.system(size: 15, weight: .semibold))
        .foregroundStyle(Color.filEncre)
        .multilineTextAlignment(.center)
        .lineLimit(2)
      Text(name)
        .font(.system(size: 12, weight: .medium))
        .foregroundStyle(Color.filEncre.opacity(0.6))
        .lineLimit(1)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .containerBackground(for: .widget) {
      LinearGradient(colors: [Color.filCreme, Color(red: 0.953, green: 0.925, blue: 0.882)], startPoint: .top, endPoint: .bottom)
    }
  }
}

struct MoodWidget: Widget {
  let kind = "FilMood"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: FilProvider()) { entry in
      MoodView(entry: entry)
    }
    .configurationDisplayName("Humeur de ta moitié")
    .description("L'humeur du moment de ta moitié.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}

// MARK: - Widget « Photos partagées » (défilement automatique)

struct PhotoEntry: TimelineEntry {
  let date: Date
  let index: Int
}

struct PhotoProvider: TimelineProvider {
  func placeholder(in context: Context) -> PhotoEntry { PhotoEntry(date: Date(), index: 0) }
  func getSnapshot(in context: Context, completion: @escaping (PhotoEntry) -> Void) {
    completion(PhotoEntry(date: Date(), index: 0))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<PhotoEntry>) -> Void) {
    let count = max(1, Shared.int("photo_count"))
    let now = Date()
    var entries: [PhotoEntry] = []
    // Une photo différente toutes les 15 min, sur ~12 h ; iOS avance tout seul.
    for i in 0..<48 {
      if let d = Calendar.current.date(byAdding: .minute, value: i * 15, to: now) {
        entries.append(PhotoEntry(date: d, index: i % count))
      }
    }
    completion(Timeline(entries: entries, policy: .atEnd))
  }
}

struct PhotoView: View {
  var entry: PhotoEntry
  var body: some View {
    let count = Shared.int("photo_count")
    let key = count > 0 ? "photo_b64_\(entry.index)" : "photo_b64"
    // Photo choisie par ta moitié (Paramètres → Photo du widget) : prioritaire.
    // Sinon, défilement des dernières photos partagées.
    let b64 = Shared.str("pinned_photo_b64") ?? Shared.str(key) ?? Shared.str("photo_b64")
    ZStack {
      if let b64 = b64, let data = Data(base64Encoded: b64), let ui = UIImage(data: data) {
        Image(uiImage: ui)
          .resizable()
          .scaledToFill()
      } else {
        VStack(spacing: 6) {
          Text("📷").font(.system(size: 40))
          Text("Ajoutez une photo dans Fil")
            .font(.system(size: 12))
            .foregroundStyle(Color.filCreme.opacity(0.85))
            .multilineTextAlignment(.center)
        }
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .containerBackground(for: .widget) { Color.filEncre }
  }
}

struct PhotoWidget: Widget {
  let kind = "FilPhoto"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: PhotoProvider()) { entry in
      PhotoView(entry: entry)
    }
    .configurationDisplayName("Photos partagées")
    .description("La photo choisie par ta moitié, ou vos dernières photos en défilement.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
  }
}

// MARK: - Widget « Dessin partagé » (traits vectoriels dessinés nativement)

struct WStroke: Decodable {
  let c: String
  let w: Double
  let p: [[Double]]
}

func parseStrokes(_ s: String?) -> [WStroke] {
  guard let s = s, let d = s.data(using: .utf8) else { return [] }
  return (try? JSONDecoder().decode([WStroke].self, from: d)) ?? []
}

func colorFromHex(_ hex: String) -> Color {
  var h = hex.trimmingCharacters(in: .whitespacesAndNewlines)
  if h.hasPrefix("#") { h.removeFirst() }
  guard h.count == 6, let v = UInt64(h, radix: 16) else { return .black }
  let r = Double((v & 0xFF0000) >> 16) / 255.0
  let g = Double((v & 0x00FF00) >> 8) / 255.0
  let b = Double(v & 0x0000FF) / 255.0
  return Color(red: r, green: g, blue: b)
}

struct DrawingView: View {
  var entry: DayEntry
  var body: some View {
    let strokes = parseStrokes(Shared.str("drawing_json"))
    ZStack {
      if strokes.isEmpty {
        VStack(spacing: 6) {
          Text("🎨").font(.system(size: 40))
          Text("Dessinez à deux dans Fil")
            .font(.system(size: 12))
            .foregroundStyle(Color.filEncre.opacity(0.6))
            .multilineTextAlignment(.center)
        }
      } else {
        Canvas { ctx, size in
          for st in strokes {
            var path = Path()
            for (i, pt) in st.p.enumerated() where pt.count >= 2 {
              let point = CGPoint(x: pt[0] * size.width, y: pt[1] * size.height)
              if i == 0 { path.move(to: point) } else { path.addLine(to: point) }
            }
            ctx.stroke(
              path,
              with: .color(colorFromHex(st.c)),
              style: StrokeStyle(lineWidth: max(1.5, st.w * 0.6), lineCap: .round, lineJoin: .round)
            )
          }
        }
        .padding(6)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    // Même fond que la toile dans l'app (la gomme dessine avec cette couleur).
    .containerBackground(for: .widget) { Color(red: 0.953, green: 0.925, blue: 0.882) }
  }
}

struct DrawingWidget: Widget {
  let kind = "FilDrawing"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: FilProvider()) { entry in
      DrawingView(entry: entry)
    }
    .configurationDisplayName("Dessin partagé")
    .description("Votre dessin libre partagé.")
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}

// MARK: - Petits éléments communs

func initialOf(_ name: String?) -> String {
  guard let c = name?.trimmingCharacters(in: .whitespaces).first else { return "♡" }
  return String(c).uppercased()
}

struct InitialBadge: View {
  let name: String?
  var size: CGFloat = 36
  var body: some View {
    Text(initialOf(name))
      .font(.system(size: size * 0.44, weight: .bold, design: .rounded))
      .foregroundStyle(Color.filCreme)
      .frame(width: size, height: size)
      .background(Circle().fill(Color.filCreme.opacity(0.18)))
      .overlay(Circle().stroke(Color.filCreme.opacity(0.35), lineWidth: 1))
  }
}

func formatKm(_ km: Int) -> String {
  let f = NumberFormatter()
  f.numberStyle = .decimal
  f.groupingSeparator = " "
  f.usesGroupingSeparator = true
  return (f.string(from: NSNumber(value: km)) ?? "\(km)") + " km"
}

// MARK: - Widget « Notre distance »

struct DistanceView: View {
  @Environment(\.widgetFamily) var family
  var entry: DayEntry
  var body: some View {
    let km = Shared.str("distance_km").flatMap { Int($0) }
    let me = Shared.str("my_name")
    let partner = Shared.str("partner_name")
    let together = (km ?? 99) < 3
    Group {
      switch family {
      case .accessoryInline:
        Text(km == nil ? "Fil 💛" : together ? "💞 Enfin ensemble" : "💞 \(formatKm(km ?? 0))")
      case .accessoryRectangular:
        VStack(alignment: .leading, spacing: 1) {
          Text(together ? "Enfin ensemble" : "Notre distance")
            .font(.system(size: 12, weight: .semibold))
          Text(km == nil ? "—" : together ? "💞" : formatKm(km ?? 0))
            .font(.system(size: 22, weight: .bold, design: .rounded))
            .minimumScaleFactor(0.6)
            .lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      default:
        VStack(spacing: 8) {
          if let km = km {
            Text(together ? "Enfin ensemble !" : "Notre distance")
              .font(.system(size: 13, weight: .semibold))
              .foregroundStyle(Color.filCreme.opacity(0.85))
              .lineLimit(1)
            if !together {
              Text(formatKm(km))
                .font(.system(size: family == .systemSmall ? 24 : 30, weight: .bold, design: .rounded))
                .foregroundStyle(Color.filAmbre)
                .minimumScaleFactor(0.6)
                .lineLimit(1)
            }
            HStack(spacing: 6) {
              InitialBadge(name: me, size: family == .systemSmall ? 32 : 38)
              if together {
                Text("💞").font(.system(size: 20))
              } else {
                Line().stroke(Color.filCreme.opacity(0.6), style: StrokeStyle(lineWidth: 1.5, dash: [3, 4]))
                  .frame(height: 1.5)
                Text("💞").font(.system(size: 16))
                Line().stroke(Color.filCreme.opacity(0.6), style: StrokeStyle(lineWidth: 1.5, dash: [3, 4]))
                  .frame(height: 1.5)
              }
              InitialBadge(name: partner, size: family == .systemSmall ? 32 : 38)
            }
          } else {
            Text("📍").font(.system(size: 34))
            Text("Activez la position dans Fil")
              .font(.system(size: 12))
              .foregroundStyle(Color.filCreme.opacity(0.75))
              .multilineTextAlignment(.center)
          }
        }
        .padding(.horizontal, 4)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .containerBackground(for: .widget) {
      LinearGradient(colors: [Color.filPrune, Color.filEncre], startPoint: .topLeading, endPoint: .bottomTrailing)
    }
    .widgetURL(URL(string: "fil:///map"))
  }
}

struct Line: Shape {
  func path(in rect: CGRect) -> Path {
    var p = Path()
    p.move(to: CGPoint(x: rect.minX, y: rect.midY))
    p.addLine(to: CGPoint(x: rect.maxX, y: rect.midY))
    return p
  }
}

struct DistanceWidget: Widget {
  let kind = "FilDistance"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: FilProvider()) { entry in
      DistanceView(entry: entry)
    }
    .configurationDisplayName("Notre distance")
    .description("Les kilomètres qui vous séparent — jusqu'aux retrouvailles.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline])
  }
}

// MARK: - Widget « Compteur ensemble » (jours + heures:minutes:secondes en direct)

struct TimerView: View {
  @Environment(\.widgetFamily) var family
  var entry: DayEntry
  var body: some View {
    let since = parseDay(Shared.str("together_since"))
    let midnight = Calendar.current.startOfDay(for: entry.date)
    Group {
      if let since = since {
        let days = max(0, daysBetween(since, entry.date))
        if family == .accessoryRectangular {
          VStack(alignment: .leading, spacing: 1) {
            Text("Ensemble depuis")
              .font(.system(size: 12, weight: .semibold))
            HStack(alignment: .firstTextBaseline, spacing: 4) {
              Text("\(days) j")
                .font(.system(size: 20, weight: .bold, design: .rounded))
              Text(midnight, style: .timer)
                .font(.system(size: 15, weight: .medium, design: .rounded))
                .monospacedDigit()
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        } else {
          VStack(spacing: 4) {
            Text("💞 Ensemble depuis")
              .font(.system(size: 13, weight: .semibold))
              .foregroundStyle(Color.filCreme.opacity(0.9))
              .lineLimit(1)
            if family == .systemSmall {
              Text("\(days)")
                .font(.system(size: 38, weight: .bold, design: .rounded))
                .foregroundStyle(Color.filCreme)
                .minimumScaleFactor(0.6)
                .lineLimit(1)
              Text(days == 1 ? "jour" : "jours")
                .font(.system(size: 12, weight: .medium))
                .foregroundStyle(Color.filCreme.opacity(0.8))
              Text(midnight, style: .timer)
                .font(.system(size: 17, weight: .semibold, design: .rounded))
                .monospacedDigit()
                .multilineTextAlignment(.center)
                .foregroundStyle(Color.filCreme)
            } else {
              HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text("\(days)")
                  .font(.system(size: 40, weight: .bold, design: .rounded))
                Text(days == 1 ? "jour" : "jours")
                  .font(.system(size: 15, weight: .medium))
                  .opacity(0.85)
                Text(midnight, style: .timer)
                  .font(.system(size: 30, weight: .semibold, design: .rounded))
                  .monospacedDigit()
                  .multilineTextAlignment(.leading)
              }
              .foregroundStyle(Color.filCreme)
              .minimumScaleFactor(0.6)
              .lineLimit(1)
              Text("et chaque seconde compte")
                .font(.system(size: 12))
                .foregroundStyle(Color.filCreme.opacity(0.75))
            }
          }
          .padding(.horizontal, 6)
        }
      } else {
        Text("Réglez votre date dans Fil")
          .font(.system(size: 13))
          .foregroundStyle(Color.filCreme.opacity(0.75))
          .multilineTextAlignment(.center)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .containerBackground(for: .widget) {
      LinearGradient(colors: [Color.filCorail, Color.filPrune], startPoint: .topLeading, endPoint: .bottomTrailing)
    }
  }
}

struct TimerWidget: Widget {
  let kind = "FilTimer"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: FilProvider()) { entry in
      TimerView(entry: entry)
    }
    .configurationDisplayName("Compteur ensemble")
    .description("Jours, heures, minutes et secondes depuis votre premier jour.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
  }
}

// MARK: - Widget « Tu me manques » (dernière attention reçue)

struct MissView: View {
  @Environment(\.widgetFamily) var family
  var entry: DayEntry
  var body: some View {
    let message = Shared.str("nudge_message")
    let from = Shared.str("nudge_from") ?? Shared.str("partner_name")
    let at = Shared.str("nudge_at").flatMap { Double($0) }.map { Date(timeIntervalSince1970: $0) }
    Group {
      if family == .accessoryRectangular {
        VStack(alignment: .leading, spacing: 1) {
          Text(from ?? "Ta moitié")
            .font(.system(size: 12, weight: .semibold))
            .lineLimit(1)
          Text(message ?? "pense à toi 💛")
            .font(.system(size: 15, weight: .bold))
            .lineLimit(2)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      } else {
        VStack(spacing: 8) {
          HStack(spacing: 8) {
            InitialBadge(name: from, size: family == .systemSmall ? 30 : 38)
            if family != .systemSmall {
              Text(from ?? "Ta moitié")
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(Color.filCreme.opacity(0.9))
                .lineLimit(1)
              Spacer(minLength: 0)
            }
          }
          Text(message ?? "Ta moitié pense à toi 💛")
            .font(.system(size: family == .systemSmall ? 15 : 17, weight: .semibold))
            .foregroundStyle(Color.filCreme)
            .multilineTextAlignment(.center)
            .lineLimit(3)
            .minimumScaleFactor(0.8)
            .padding(.horizontal, 10)
            .padding(.vertical, 8)
            .frame(maxWidth: .infinity)
            .background(RoundedRectangle(cornerRadius: 14).fill(Color.filCreme.opacity(0.16)))
          if let at = at, message != nil {
            (Text("il y a ") + Text(at, style: .relative))
              .font(.system(size: 11))
              .foregroundStyle(Color.filCreme.opacity(0.7))
              .lineLimit(1)
          }
        }
        .padding(.horizontal, 2)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .containerBackground(for: .widget) {
      LinearGradient(colors: [Color.filCorail, Color.filPrune], startPoint: .top, endPoint: .bottom)
    }
  }
}

struct MissWidget: Widget {
  let kind = "FilMiss"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: FilProvider()) { entry in
      MissView(entry: entry)
    }
    .configurationDisplayName("Tu me manques")
    .description("La dernière attention envoyée par ta moitié, dès qu'elle arrive.")
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
  }
}

// MARK: - Widget « Photo du jour » (photos envoyées POUR le widget, en direct)

struct LiveEntry: TimelineEntry {
  let date: Date
  let index: Int
}

func widgetDay(_ date: Date) -> String {
  let f = DateFormatter()
  f.calendar = Calendar(identifier: .gregorian)
  f.locale = Locale(identifier: "en_US_POSIX")
  f.timeZone = .current
  f.dateFormat = "yyyy-MM-dd"
  return f.string(from: date)
}

struct LiveProvider: TimelineProvider {
  func placeholder(in context: Context) -> LiveEntry { LiveEntry(date: Date(), index: 0) }
  func getSnapshot(in context: Context, completion: @escaping (LiveEntry) -> Void) {
    completion(LiveEntry(date: Date(), index: max(0, Shared.int("wp_count") - 1)))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<LiveEntry>) -> Void) {
    let count = Shared.int("wp_count")
    let now = Date()
    guard count > 1 else {
      let next = Calendar.current.date(byAdding: .hour, value: 1, to: now) ?? now
      completion(Timeline(entries: [LiveEntry(date: now, index: 0)], policy: .after(next)))
      return
    }
    // On commence par la plus récente, puis elles défilent toutes les 20 s.
    var entries: [LiveEntry] = []
    for i in 0..<180 {
      let index = ((count - 1 - i) % count + count) % count
      entries.append(LiveEntry(date: now.addingTimeInterval(Double(i) * 20), index: index))
    }
    completion(Timeline(entries: entries, policy: .atEnd))
  }
}

struct LivePhotoView: View {
  var entry: LiveEntry
  var body: some View {
    let count = Shared.int("wp_count")
    let index = count > 0 ? min(entry.index, count - 1) : 0
    let b64 = count > 0 ? Shared.str("wp_b64_\(index)") : nil
    let caption = count > 0 ? Shared.str("wp_caption_\(index)") : nil
    let from = Shared.str("wp_from")
    let isToday = Shared.str("wp_day") == widgetDay(entry.date)
    let total = max(Shared.int("wp_total"), count)
    let image: UIImage? = b64.flatMap { Data(base64Encoded: $0) }.flatMap { UIImage(data: $0) }
    ZStack {
      if image == nil {
        VStack(spacing: 6) {
          Text("📷").font(.system(size: 40))
          Text("Touchez pour envoyer une photo à ta moitié")
            .font(.system(size: 12))
            .foregroundStyle(Color.filCreme.opacity(0.85))
            .multilineTextAlignment(.center)
        }
        .padding(8)
      } else {
        // Nombre de photos reçues aujourd'hui, en haut à droite.
        if isToday && total > 1 {
          VStack {
            HStack {
              Spacer()
              Text("\(total)")
                .font(.system(size: 13, weight: .bold, design: .rounded))
                .foregroundStyle(Color.filEncre)
                .padding(.horizontal, 8)
                .padding(.vertical, 4)
                .background(RoundedRectangle(cornerRadius: 9).fill(Color.filAmbre))
            }
            Spacer()
          }
          .padding(10)
        }
        if from != nil || caption != nil {
          VStack {
            Spacer()
            HStack(spacing: 6) {
              InitialBadge(name: from, size: 22)
              Text(caption ?? from ?? "")
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(Color.white)
                .lineLimit(1)
              Spacer(minLength: 0)
            }
            .padding(.horizontal, 10)
            .padding(.top, 20)
            .padding(.bottom, 9)
            .background(
              LinearGradient(colors: [Color.black.opacity(0), Color.black.opacity(0.6)], startPoint: .top, endPoint: .bottom)
            )
          }
        }
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .containerBackground(for: .widget) {
      if let image = image {
        Image(uiImage: image).resizable().scaledToFill()
      } else {
        Color.filEncre
      }
    }
    .widgetURL(URL(string: "fil:///album?camera=1"))
  }
}

struct LivePhotoWidget: Widget {
  let kind = "FilLivePhoto"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: LiveProvider()) { entry in
      LivePhotoView(entry: entry)
    }
    .configurationDisplayName("Photo du jour")
    .description("Les photos que ta moitié t'envoie pour ton widget. Touche-le pour lui en envoyer une.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    .contentMarginsDisabled()
  }
}

// MARK: - Bundle

@main
struct FilWidgets: WidgetBundle {
  var body: some Widget {
    CountdownWidget()
    TogetherWidget()
    PartnerWidget()
    MoodWidget()
    PhotoWidget()
    DrawingWidget()
    DistanceWidget()
    TimerWidget()
    MissWidget()
    LivePhotoWidget()
  }
}
