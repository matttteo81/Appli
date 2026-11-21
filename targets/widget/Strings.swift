import Foundation

/// Textes des widgets dans la langue choisie dans Fil (rangée par l'app dans
/// l'App Group, clé `lang`), sinon celle du téléphone, sinon l'anglais.
enum W {
  static var lang: String {
    if let l = UserDefaults(suiteName: "group.com.matteo81.fil.widgets")?.string(forKey: "lang"), !l.isEmpty {
      return l
    }
    return Locale.preferredLanguages.first.map { String($0.prefix(2)) } ?? "en"
  }

  static func t(_ key: String) -> String {
    let table = WidgetStrings.all
    return table[lang]?[key] ?? table["en"]?[key] ?? table["fr"]?[key] ?? key
  }
}
