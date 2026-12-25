import CoreHaptics
import ExpoModulesCore
import UIKit

/// What the reader's hand feels.
///
/// `bump` is one of the phone's own small touches, at a chosen strength. `play`
/// is a short written touch: taps, and one swell that rises and falls under
/// them. `hold` is a hum that follows a finger until `letGo`.
///
/// It lives in this pod so that adding it changes no pod file. It has nothing
/// to do with the editor.
public class UnfoldTouchModule: Module {
  private let hand = TouchHand()
  private let bumps = TouchBumps()

  public func definition() -> ModuleDefinition {
    Name("UnfoldTouch")

    Function("bump") { (kind: String, strength: Double) in
      let bumps = self.bumps
      DispatchQueue.main.async { bumps.play(kind, strength: CGFloat(strength)) }
    }

    /// `taps`: [when (ms), strength, edge]. `swell`: [when (ms), strength]. `edge`: how crisp the swell is.
    Function("play") { (taps: [[Double]], swell: [[Double]], edge: Double) in
      self.hand.play(taps: taps, swell: swell, edge: edge)
    }

    Function("hold") { (strength: Double, edge: Double) in
      self.hand.hold(strength: strength, edge: edge)
    }

    Function("letGo") {
      self.hand.letGo()
    }

    Function("still") {
      self.hand.still()
    }
  }
}

/// The phone's own touches, kept ready so that they answer at once. Main thread only.
private final class TouchBumps {
  private var impacts: [String: UIImpactFeedbackGenerator] = [:]
  private lazy var selection = UISelectionFeedbackGenerator()
  private lazy var notice = UINotificationFeedbackGenerator()

  func play(_ kind: String, strength: CGFloat) {
    switch kind {
    case "select":
      selection.selectionChanged()
      selection.prepare()
    case "success":
      notice.notificationOccurred(.success)
    case "warning":
      notice.notificationOccurred(.warning)
    case "error":
      notice.notificationOccurred(.error)
    default:
      let impact = impacts[kind] ?? make(kind)
      impacts[kind] = impact
      impact.impactOccurred(intensity: min(max(strength, 0), 1))
      impact.prepare()
    }
  }

  private func make(_ kind: String) -> UIImpactFeedbackGenerator {
    switch kind {
    case "soft": return UIImpactFeedbackGenerator(style: .soft)
    case "medium": return UIImpactFeedbackGenerator(style: .medium)
    case "heavy": return UIImpactFeedbackGenerator(style: .heavy)
    default: return UIImpactFeedbackGenerator(style: .light)
    }
  }
}

/// Written touches. Everything happens on one queue, so starting the engine never holds up a frame.
/// A phone without Core Haptics, or one that refuses, stays still.
private final class TouchHand {
  private let queue = DispatchQueue(label: "app.unfold.touch", qos: .userInteractive)
  private let able = CHHapticEngine.capabilitiesForHardware().supportsHaptics
  private var engine: CHHapticEngine?
  private var running = false
  /// What is still being felt, and when the last of it is over (engine time).
  private var players: [(player: CHHapticPatternPlayer, ends: TimeInterval)] = []
  private var held: CHHapticAdvancedPatternPlayer?
  /// A hum ends by itself after this long, whatever happens to the finger (seconds).
  private let longestHold: TimeInterval = 20

  func play(taps: [[Double]], swell: [[Double]], edge: Double) {
    guard able else { return }
    queue.async {
      do {
        try self.begin(taps: taps, swell: swell, edge: edge)
      } catch {
        // The phone may have stopped the engine without having said so yet.
        self.running = false
        self.players = []
        try? self.begin(taps: taps, swell: swell, edge: edge)
      }
    }
  }

  private func begin(taps: [[Double]], swell: [[Double]], edge: Double) throws {
    let engine = try started()
    // A curve changes every event of its pattern, so the taps have a pattern of their own.
    let patterns = [try pattern(taps: taps), try pattern(swell: swell, edge: edge)].compactMap { $0 }
    let now = engine.currentTime
    players.removeAll { $0.ends < now }
    for pattern in patterns {
      let player = try engine.makePlayer(with: pattern)
      try player.start(atTime: now)
      players.append((player: player, ends: now + pattern.duration + 0.1))
    }
  }

  func hold(strength: Double, edge: Double) {
    guard able else { return }
    queue.async {
      do {
        let engine = try self.started()
        let player: CHHapticAdvancedPatternPlayer
        if let held = self.held {
          player = held
          try player.sendParameters(self.steering(strength: strength, edge: edge), atTime: CHHapticTimeImmediate)
        } else {
          let hum = CHHapticEvent(
            eventType: .hapticContinuous,
            parameters: [
              CHHapticEventParameter(parameterID: .hapticIntensity, value: 1),
              CHHapticEventParameter(parameterID: .hapticSharpness, value: 0),
            ],
            relativeTime: 0,
            duration: self.longestHold
          )
          player = try engine.makeAdvancedPlayer(with: CHHapticPattern(events: [hum], parameters: self.steering(strength: strength, edge: edge)))
          player.completionHandler = { [weak self, weak player] _ in
            self?.queue.async {
              guard let self, let player, self.held === player else { return }
              self.held = nil
            }
          }
          try player.start(atTime: CHHapticTimeImmediate)
          self.held = player
        }
      } catch {
        self.running = false
        self.held = nil
      }
    }
  }

  func letGo() {
    queue.async {
      try? self.held?.stop(atTime: CHHapticTimeImmediate)
      self.held = nil
    }
  }

  func still() {
    queue.async {
      for (player, _) in self.players { try? player.stop(atTime: CHHapticTimeImmediate) }
      self.players = []
      try? self.held?.stop(atTime: CHHapticTimeImmediate)
      self.held = nil
    }
  }

  private func steering(strength: Double, edge: Double) -> [CHHapticDynamicParameter] {
    [
      CHHapticDynamicParameter(parameterID: .hapticIntensityControl, value: share(strength), relativeTime: 0),
      CHHapticDynamicParameter(parameterID: .hapticSharpnessControl, value: share(edge), relativeTime: 0),
    ]
  }

  private func started() throws -> CHHapticEngine {
    if let engine {
      if !running {
        try engine.start()
        running = true
      }
      return engine
    }
    let made = try CHHapticEngine()
    // It never takes part in sound, so music, narration and recording don't notice it.
    made.playsHapticsOnly = true
    made.isAutoShutdownEnabled = true
    made.stoppedHandler = { [weak self] _ in self?.lost() }
    made.resetHandler = { [weak self] in self?.lost() }
    try made.start()
    engine = made
    running = true
    return made
  }

  /// The phone took the engine back. It starts again with the next touch.
  private func lost() {
    queue.async {
      self.running = false
      // This can come late, when the next touch is already playing. What is over is dropped by `begin`.
      try? self.held?.stop(atTime: CHHapticTimeImmediate)
      self.held = nil
    }
  }

  private func pattern(taps: [[Double]]) throws -> CHHapticPattern? {
    let events = taps.filter { $0.count == 3 }.map { tap in
      CHHapticEvent(
        eventType: .hapticTransient,
        parameters: [
          CHHapticEventParameter(parameterID: .hapticIntensity, value: share(tap[1])),
          CHHapticEventParameter(parameterID: .hapticSharpness, value: share(tap[2])),
        ],
        relativeTime: max(0, tap[0]) / 1000
      )
    }
    return events.isEmpty ? nil : try CHHapticPattern(events: events, parameters: [])
  }

  private func pattern(swell: [[Double]], edge: Double) throws -> CHHapticPattern? {
    let points = swell.filter { $0.count == 2 }
    guard let first = points.first, let last = points.last, last[0] > first[0] else { return nil }
    let begins = max(0, first[0]) / 1000
    let hum = CHHapticEvent(
      eventType: .hapticContinuous,
      parameters: [
        CHHapticEventParameter(parameterID: .hapticIntensity, value: 1),
        CHHapticEventParameter(parameterID: .hapticSharpness, value: share(edge)),
      ],
      relativeTime: begins,
      duration: (last[0] - first[0]) / 1000
    )
    let curve = CHHapticParameterCurve(
      parameterID: .hapticIntensityControl,
      controlPoints: points.map {
        CHHapticParameterCurve.ControlPoint(relativeTime: ($0[0] - first[0]) / 1000, value: share($0[1]))
      },
      relativeTime: begins
    )
    return try CHHapticPattern(events: [hum], parameterCurves: [curve])
  }

  private func share(_ value: Double) -> Float {
    Float(min(max(value, 0), 1))
  }
}
