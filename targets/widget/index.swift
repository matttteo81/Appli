import WidgetKit
import SwiftUI
import UIKit
import ImageIO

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
    let label = Shared.str("reunion_label") ?? W.t("reunion")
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
          Text(d == 1 ? W.t("day") : W.t("days"))
            .font(.system(size: 14, weight: .medium))
            .foregroundStyle(Color.filCreme.opacity(0.8))
        } else if d == 0 {
          Text(W.t("today"))
            .font(.system(size: 18, weight: .bold))
            .foregroundStyle(Color.filAmbre)
            .multilineTextAlignment(.center)
        } else {
          Text("💞")
            .font(.system(size: 40))
        }
      } else {
        Text(W.t("addDate"))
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
        .environment(\.locale, Locale(identifier: W.lang))
    }
    .configurationDisplayName(W.t("countdownName"))
    .description(W.t("countdownDesc"))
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
      Text("💞 " + W.t("togetherSince"))
        .font(.system(size: 13, weight: .semibold))
        .foregroundStyle(Color.filCreme.opacity(0.85))
        .lineLimit(1)
      if let since = since {
        let d = max(0, daysBetween(since, entry.date))
        Text("\(d)")
          .font(.system(size: 44, weight: .bold, design: .rounded))
          .foregroundStyle(Color.filCreme)
        Text(d == 1 ? W.t("day") : W.t("days"))
          .font(.system(size: 14, weight: .medium))
          .foregroundStyle(Color.filCreme.opacity(0.8))
      } else {
        Text(W.t("setDate"))
          .font(.system(size: 13))
          .foregroundStyle(Color.filCreme.opacity(0.7))
          .multilineTextAlignment(.center)
      }
      if streak > 0 {
        Text("🔥 " + W.t("streak").replacingOccurrences(of: "%@", with: "\(streak)"))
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
        .environment(\.locale, Locale(identifier: W.lang))
    }
    .configurationDisplayName(W.t("togetherName"))
    .description(W.t("togetherDesc"))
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
    let name = Shared.str("partner_name") ?? W.t("partner")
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
        .environment(\.locale, Locale(identifier: W.lang))
    }
    .configurationDisplayName(W.t("partner"))
    .description(W.t("partnerDesc"))
    .supportedFamilies([.systemSmall, .systemMedium])
  }
}

// MARK: - Widget « Humeur du partenaire »

struct MoodView: View {
  var entry: DayEntry
  var body: some View {
    let name = Shared.str("partner_name") ?? W.t("partner")
    let emoji = Shared.str("partner_mood_emoji") ?? "🌙"
    let label = Shared.str("partner_mood_label") ?? W.t("waiting")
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
        .environment(\.locale, Locale(identifier: W.lang))
    }
    .configurationDisplayName(W.t("moodName"))
    .description(W.t("moodDesc"))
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
          Text(W.t("addPhoto"))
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
        .environment(\.locale, Locale(identifier: W.lang))
    }
    .configurationDisplayName(W.t("photosName"))
    .description(W.t("photosDesc"))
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
          Text(W.t("drawTogether"))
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

struct DrawingProvider: TimelineProvider {
  func placeholder(in context: Context) -> DayEntry { DayEntry(date: Date()) }
  func getSnapshot(in context: Context, completion: @escaping (DayEntry) -> Void) {
    completion(DayEntry(date: Date()))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<DayEntry>) -> Void) {
    Feed.refresh {
      let now = Date()
      completion(Timeline(entries: [DayEntry(date: now)], policy: .after(now.addingTimeInterval(15 * 60))))
    }
  }
}

struct DrawingWidget: Widget {
  let kind = "FilDrawing"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: DrawingProvider()) { entry in
      DrawingView(entry: entry)
        .environment(\.locale, Locale(identifier: W.lang))
    }
    .configurationDisplayName(W.t("drawingName"))
    .description(W.t("drawingDesc"))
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
        Text(km == nil ? "Fil 💛" : together ? "💞 " + W.t("finallyTogether") : "💞 \(formatKm(km ?? 0))")
      case .accessoryRectangular:
        VStack(alignment: .leading, spacing: 1) {
          Text(together ? W.t("finallyTogether") : W.t("ourDistance"))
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
            Text(together ? W.t("finallyTogetherExcl") : W.t("ourDistance"))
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
            Text(W.t("enableLocation"))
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
        .environment(\.locale, Locale(identifier: W.lang))
    }
    .configurationDisplayName(W.t("ourDistance"))
    .description(W.t("distanceDesc"))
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
            Text(W.t("togetherSince"))
              .font(.system(size: 12, weight: .semibold))
            HStack(alignment: .firstTextBaseline, spacing: 4) {
              Text(W.t("daysShort").replacingOccurrences(of: "%@", with: "\(days)"))
                .font(.system(size: 20, weight: .bold, design: .rounded))
              Text(midnight, style: .timer)
                .font(.system(size: 15, weight: .medium, design: .rounded))
                .monospacedDigit()
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        } else {
          VStack(spacing: 4) {
            Text("💞 " + W.t("togetherSince"))
              .font(.system(size: 13, weight: .semibold))
              .foregroundStyle(Color.filCreme.opacity(0.9))
              .lineLimit(1)
            if family == .systemSmall {
              Text("\(days)")
                .font(.system(size: 38, weight: .bold, design: .rounded))
                .foregroundStyle(Color.filCreme)
                .minimumScaleFactor(0.6)
                .lineLimit(1)
              Text(days == 1 ? W.t("day") : W.t("days"))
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
                Text(days == 1 ? W.t("day") : W.t("days"))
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
              Text(W.t("everySecond"))
                .font(.system(size: 12))
                .foregroundStyle(Color.filCreme.opacity(0.75))
            }
          }
          .padding(.horizontal, 6)
        }
      } else {
        Text(W.t("setDate"))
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
        .environment(\.locale, Locale(identifier: W.lang))
    }
    .configurationDisplayName(W.t("timerName"))
    .description(W.t("timerDesc"))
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
          Text(from ?? W.t("partner"))
            .font(.system(size: 12, weight: .semibold))
            .lineLimit(1)
          Text(message ?? W.t("thinksOfYou"))
            .font(.system(size: 15, weight: .bold))
            .lineLimit(2)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      } else {
        VStack(spacing: 8) {
          HStack(spacing: 8) {
            InitialBadge(name: from, size: family == .systemSmall ? 30 : 38)
            if family != .systemSmall {
              Text(from ?? W.t("partner"))
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(Color.filCreme.opacity(0.9))
                .lineLimit(1)
              Spacer(minLength: 0)
            }
          }
          Text(message ?? W.t("missDefault"))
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
            Text(at, format: .relative(presentation: .named))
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
        .environment(\.locale, Locale(identifier: W.lang))
    }
    .configurationDisplayName(W.t("missName"))
    .description(W.t("missDesc"))
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
  }
}

// MARK: - Flux du widget (photos « widget » + dessin), lu directement en ligne

/// Les widgets n'attendent pas l'ouverture de l'app : à chaque rechargement
/// (déclenché par une notification ou toutes les 15 min), ils interrogent la
/// fonction serveur widget-feed avec la clé rangée par l'app dans l'App Group,
/// puis mettent en cache photos et dessin.
enum Feed {
  static let maxPhotos = 6
  private static let lock = NSLock()

  static func refresh(_ done: @escaping () -> Void) {
    guard
      let base = Shared.str("feed_url"),
      let token = Shared.str("feed_token"),
      var comps = URLComponents(string: base)
    else { done(); return }
    let since = ISO8601DateFormatter().string(from: Calendar.current.startOfDay(for: Date()))
    comps.queryItems = [URLQueryItem(name: "t", value: token), URLQueryItem(name: "since", value: since)]
    guard let url = comps.url else { done(); return }
    var req = URLRequest(url: url)
    req.timeoutInterval = 10

    URLSession.shared.dataTask(with: req) { data, _, _ in
      // On quitte la file de URLSession : les téléchargements ci-dessous
      // attendent leur réponse, ce qui la bloquerait.
      DispatchQueue.global(qos: .utility).async { handle(data, done) }
    }.resume()
  }

  private static func handle(_ data: Data?, _ done: @escaping () -> Void) {
      guard
        let data = data,
        let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
        obj["error"] == nil
      else { done(); return }
      let d = Shared.defaults
      if let drawing = obj["drawing"] as? String { d?.set(drawing, forKey: "drawing_json") }
      if let name = obj["partnerName"] as? String, !name.isEmpty { d?.set(name, forKey: "wp_from") }
      storeMusic(obj["music"] as? [String: Any])

      let photos = (obj["photos"] as? [[String: Any]]) ?? []
      let today = (obj["today"] as? Bool) ?? false
      let signature = photos.compactMap { $0["path"] as? String }.joined(separator: "|")
      if photos.isEmpty {
        d?.set(0, forKey: "wp_count")
        d?.set("", forKey: "wp_paths")
        done()
        return
      }
      if signature == d?.string(forKey: "wp_paths") { done(); return }

      // Téléchargement des photos (réduites) l'une après l'autre.
      var images: [(String, String)] = []
      for p in photos.prefix(maxPhotos) {
        guard let raw = p["url"] as? String, let u = URL(string: raw) else { continue }
        let sem = DispatchSemaphore(value: 0)
        var jpeg: Data?
        URLSession.shared.downloadTask(with: u) { file, _, _ in
          if let file = file { jpeg = thumbnailJPEG(at: file, maxPixel: 600) }
          sem.signal()
        }.resume()
        _ = sem.wait(timeout: .now() + 12)
        if let jpeg = jpeg {
          images.append((jpeg.base64EncodedString(), (p["caption"] as? String) ?? ""))
        }
      }
      lock.lock()
      for (i, img) in images.enumerated() {
        d?.set(img.0, forKey: "wp_b64_\(i)")
        d?.set(img.1, forKey: "wp_caption_\(i)")
      }
      d?.set(images.count, forKey: "wp_count")
      d?.set(today ? images.count : 0, forKey: "wp_total")
      d?.set(today ? widgetDay(Date()) : "", forKey: "wp_day")
      if images.count == photos.prefix(maxPhotos).count { d?.set(signature, forKey: "wp_paths") }
      lock.unlock()
      done()
  }
}

extension Feed {
  /// Dernier morceau envoyé par ta moitié (« Partager → Fil ») : texte +
  /// pochette réduite (en cache).
  static func storeMusic(_ m: [String: Any]?) {
    let d = Shared.defaults
    guard let m = m, (m["connected"] as? Bool) == true, let title = m["title"] as? String, !title.isEmpty else {
      d?.set(m == nil ? "" : "0", forKey: "music_connected")
      d?.set("", forKey: "music_title")
      return
    }
    d?.set("1", forKey: "music_connected")
    d?.set(title, forKey: "music_title")
    d?.set((m["artist"] as? String) ?? "", forKey: "music_artist")
    d?.set((m["playing"] as? Bool) == true ? "1" : "0", forKey: "music_playing")
    d?.set((m["url"] as? String) ?? "", forKey: "music_url")
    d?.set((m["played_at"] as? String) ?? (m["at"] as? String) ?? "", forKey: "music_when")
    d?.set((m["note"] as? String) ?? "", forKey: "music_note")
    let art = (m["art"] as? String) ?? ""
    if art != d?.string(forKey: "music_art_url") {
      var b64 = ""
      if let u = URL(string: art), !art.isEmpty {
        let sem = DispatchSemaphore(value: 0)
        URLSession.shared.downloadTask(with: u) { file, _, _ in
          if let file = file, let jpeg = thumbnailJPEG(at: file, maxPixel: 360) {
            b64 = jpeg.base64EncodedString()
          }
          sem.signal()
        }.resume()
        _ = sem.wait(timeout: .now() + 8)
      }
      d?.set(b64, forKey: "music_art_b64")
      d?.set(b64.isEmpty ? "" : art, forKey: "music_art_url")
    }
  }
}

/// Réduit une image sans la charger entièrement (les widgets ont peu de mémoire).
func thumbnailJPEG(at url: URL, maxPixel: Int) -> Data? {
  guard let source = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
  let options: [CFString: Any] = [
    kCGImageSourceCreateThumbnailFromImageAlways: true,
    kCGImageSourceCreateThumbnailWithTransform: true,
    kCGImageSourceThumbnailMaxPixelSize: maxPixel,
  ]
  guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else {
    return nil
  }
  let out = NSMutableData()
  guard let dest = CGImageDestinationCreateWithData(out as CFMutableData, "public.jpeg" as CFString, 1, nil) else {
    return nil
  }
  CGImageDestinationAddImage(dest, image, [kCGImageDestinationLossyCompressionQuality: 0.6] as CFDictionary)
  guard CGImageDestinationFinalize(dest) else { return nil }
  return out as Data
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
    Feed.refresh {
      let count = Shared.int("wp_count")
      let now = Date()
      let later = now.addingTimeInterval(15 * 60)
      guard count > 1 else {
        completion(Timeline(entries: [LiveEntry(date: now, index: 0)], policy: .after(later)))
        return
      }
      // On commence par la plus récente, puis elles défilent toutes les 20 s
      // pendant 15 min ; ensuite le widget revérifie s'il y en a de nouvelles.
      var entries: [LiveEntry] = []
      for i in 0..<45 {
        let index = ((count - 1 - i) % count + count) % count
        entries.append(LiveEntry(date: now.addingTimeInterval(Double(i) * 20), index: index))
      }
      completion(Timeline(entries: entries, policy: .after(later)))
    }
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
          Text(W.t("tapToSend"))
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
        .environment(\.locale, Locale(identifier: W.lang))
    }
    .configurationDisplayName(W.t("livePhotoName"))
    .description(W.t("livePhotoDesc"))
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    .contentMarginsDisabled()
  }
}

// MARK: - Widget « Ce que ta moitié t'a fait écouter »

struct MusicProvider: TimelineProvider {
  func placeholder(in context: Context) -> DayEntry { DayEntry(date: Date()) }
  func getSnapshot(in context: Context, completion: @escaping (DayEntry) -> Void) {
    completion(DayEntry(date: Date()))
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<DayEntry>) -> Void) {
    Feed.refresh {
      let now = Date()
      // iOS limite les rafraîchissements : on redemande toutes les 10 min.
      completion(Timeline(entries: [DayEntry(date: now)], policy: .after(now.addingTimeInterval(10 * 60))))
    }
  }
}

func isoDate(_ s: String?) -> Date? {
  guard let s = s, !s.isEmpty else { return nil }
  let f = ISO8601DateFormatter()
  f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
  if let d = f.date(from: s) { return d }
  f.formatOptions = [.withInternetDateTime]
  return f.date(from: s)
}

struct MusicView: View {
  @Environment(\.widgetFamily) var family
  var entry: DayEntry
  var body: some View {
    let name = Shared.str("partner_name") ?? Shared.str("wp_from") ?? W.t("partner")
    let title = Shared.str("music_title")
    let artist = Shared.str("music_artist") ?? ""
    let playing = Shared.str("music_playing") == "1"
    let when = isoDate(Shared.str("music_when"))
    let art: UIImage? = Shared.str("music_art_b64").flatMap { Data(base64Encoded: $0) }.flatMap { UIImage(data: $0) }
    let note = Shared.str("music_note") ?? ""
    let status: Text = playing
      ? Text("● " + W.t("listening"))
      : (when.map { Text(W.t("sharedPrefix")) + Text($0, format: .relative(presentation: .named)) } ?? Text(""))

    Group {
      if family == .accessoryRectangular {
        VStack(alignment: .leading, spacing: 1) {
          Text("🎧 \(name)").font(.system(size: 12, weight: .semibold)).lineLimit(1)
          Text(title ?? W.t("noSong")).font(.system(size: 15, weight: .bold)).lineLimit(1)
          if !artist.isEmpty { Text(artist).font(.system(size: 12)).lineLimit(1) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      } else if let title = title {
        HStack(spacing: 12) {
          if family != .systemSmall {
            artView(art, size: 96)
          }
          VStack(alignment: .leading, spacing: 3) {
            Text("🎧 \(name.uppercased())")
              .font(.system(size: 11, weight: .bold))
              .foregroundStyle(Color.filAmbre)
              .lineLimit(1)
            Spacer(minLength: 0)
            Text(title)
              .font(.system(size: family == .systemSmall ? 15 : 17, weight: .bold))
              .foregroundStyle(Color.filCreme)
              .lineLimit(2)
            Text(artist)
              .font(.system(size: 13))
              .foregroundStyle(Color.filCreme.opacity(0.8))
              .lineLimit(1)
            if !note.isEmpty && family != .systemSmall {
              Text(W.t("quote").replacingOccurrences(of: "%@", with: note))
                .font(.system(size: 12).italic())
                .foregroundStyle(Color.filCreme.opacity(0.9))
                .lineLimit(1)
            }
            status
              .font(.system(size: 11, weight: .semibold))
              .foregroundStyle(playing ? Color(red: 0.11, green: 0.73, blue: 0.33) : Color.filCreme.opacity(0.6))
              .lineLimit(1)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(family == .systemSmall ? 2 : 0)
      } else {
        VStack(spacing: 6) {
          Text("🎧").font(.system(size: 34))
          Text(W.t("musicEmpty").replacingOccurrences(of: "%@", with: name))
            .font(.system(size: 12))
            .foregroundStyle(Color.filCreme.opacity(0.8))
            .multilineTextAlignment(.center)
        }
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .containerBackground(for: .widget) {
      ZStack {
        Color.filEncre
        // Petite pochette : en fond flouté sur le petit format.
        if family == .systemSmall, let art = art {
          Image(uiImage: art).resizable().scaledToFill().blur(radius: 14).opacity(0.55)
          Color.filEncre.opacity(0.35)
        }
      }
    }
    .widgetURL(URL(string: "fil:///playlist"))
  }

  @ViewBuilder
  func artView(_ art: UIImage?, size: CGFloat) -> some View {
    if let art = art {
      Image(uiImage: art).resizable().scaledToFill()
        .frame(width: size, height: size)
        .clipShape(RoundedRectangle(cornerRadius: 12))
    } else {
      RoundedRectangle(cornerRadius: 12).fill(Color.filPrune)
        .frame(width: size, height: size)
        .overlay(Text("🎵").font(.system(size: 34)))
    }
  }
}

struct MusicWidget: Widget {
  let kind = "FilMusic"
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: MusicProvider()) { entry in
      MusicView(entry: entry)
        .environment(\.locale, Locale(identifier: W.lang))
    }
    .configurationDisplayName(W.t("musicName"))
    .description(W.t("musicDesc"))
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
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
    MusicWidget()
  }
}
