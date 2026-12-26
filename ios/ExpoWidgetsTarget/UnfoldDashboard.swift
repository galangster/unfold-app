import WidgetKit
import SwiftUI
internal import ExpoWidgets

/// "By heart": one verse, from which a few more words go at each of seven steps.
/// It keeps the name of the large reading widget it grew out of, so that placed ones stay.
struct UnfoldDashboard: Widget {
  let name: String = "UnfoldDashboard"

  private var families: [WidgetFamily] {
    var families: [WidgetFamily] = [.systemSmall, .systemMedium, .systemLarge, .accessoryInline, .accessoryRectangular, .accessoryCircular]
    if #available(iOS 27.0, *) {
      families.append(.systemExtraLargePortrait)
    }
    return families
  }

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: name, provider: KeptProvider(name: name)) { entry in
      PictureView(entry: entry, folder: "Heart", before: [.systemLarge])
    }
    .configurationDisplayName("By heart")
    .description("A verse that hides a few more words as you learn it.")
    .supportedFamilies(families)
    // The drawing reaches the edges. The layout keeps its words clear of them.
    .contentMarginsDisabled()
  }
}
