import AVFoundation
import UIKit

/// Procedural audio engine — zero external assets, all synthesised.
/// Mirrors the Web Audio API version with AVAudioEngine.
final class AudioManager {

    static let shared = AudioManager()

    private let engine = AVAudioEngine()
    private let mixer  = AVAudioMixerNode()
    private var isMuted = false
    private var musicTimer: Timer?
    private var ambienceTimer: Timer?
    private var isAmbiencePlaying = false
    private var audioEnabled = false
    private let audioQueue = DispatchQueue(label: "com.tictactoe3d.audio", qos: .userInitiated)

    // D-minor pentatonic
    private let P: [Float] = [293.66, 349.23, 392.00, 440.00, 523.25, 587.33, 698.46, 880.00]

    private init() {
        setupEngine()
        setupLifecycleObservers()
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
        musicTimer?.invalidate()
        musicTimer = nil
        ambienceTimer?.invalidate()
        ambienceTimer = nil
        engine.stop()
    }

    // MARK: - Engine Setup

    private func setupEngine() {
        engine.attach(mixer)
        engine.connect(mixer, to: engine.mainMixerNode, format: nil)
        do {
            try AVAudioSession.sharedInstance().setCategory(.playback, mode: .default,
                                                            options: [.mixWithOthers])
            try AVAudioSession.sharedInstance().setActive(true)
            try engine.start()
            audioEnabled = true
        } catch {
            #if DEBUG
            print("AudioManager: engine start failed — \(error)")
            #endif
            audioEnabled = false
        }
    }

    // MARK: - Lifecycle

    private func setupLifecycleObservers() {
        NotificationCenter.default.addObserver(
            self, selector: #selector(handleInterruption(_:)),
            name: AVAudioSession.interruptionNotification, object: nil)
        NotificationCenter.default.addObserver(
            self, selector: #selector(handleDidBecomeActive),
            name: UIApplication.didBecomeActiveNotification, object: nil)
        NotificationCenter.default.addObserver(
            self, selector: #selector(handleDidEnterBackground),
            name: UIApplication.didEnterBackgroundNotification, object: nil)
    }

    @objc private func handleInterruption(_ notification: Notification) {
        guard let info = notification.userInfo,
              let typeValue = info[AVAudioSessionInterruptionTypeKey] as? UInt,
              let type = AVAudioSession.InterruptionType(rawValue: typeValue) else { return }
        if type == .began {
            pause()
        } else if type == .ended {
            resume()
            if !isMuted { startMusic(); startAmbience() }
        }
    }

    @objc private func handleDidBecomeActive() {
        resume()
        if !isMuted { startMusic(); startAmbience() }
    }

    @objc private func handleDidEnterBackground() {
        pause()
    }

    func pause() {
        musicTimer?.invalidate()
        musicTimer = nil
        ambienceTimer?.invalidate()
        ambienceTimer = nil
        isAmbiencePlaying = false
        engine.pause()
    }

    func resume() {
        if !engine.isRunning {
            try? engine.start()
        }
    }

    // MARK: - Mute

    @discardableResult
    func toggleMute() -> Bool {
        isMuted.toggle()
        engine.mainMixerNode.outputVolume = isMuted ? 0 : 1
        if isMuted {
            musicTimer?.invalidate()
            musicTimer = nil
        } else {
            startMusic()
        }
        return isMuted
    }

    var muted: Bool { isMuted }

    // MARK: - Background Music

    func startMusic() {
        guard engine.isRunning, musicTimer == nil, !isMuted else { return }
        scheduleLoop()
    }

    func stopMusic() {
        musicTimer?.invalidate()
        musicTimer = nil
    }

    private func scheduleLoop() {
        let bpm: Double = 72
        let beat = 60.0 / bpm
        let bar  = beat * 4

        // Pad chords — Dm → Am → Bb → Gm
        let chords: [[Float]] = [
            [P[0], P[2], P[4]],
            [P[3], P[5], P[7]],
            [P[1], P[3], P[5]],
            [P[2], P[4], P[6]]
        ]
        for (barIdx, notes) in chords.enumerated() {
            let t = Double(barIdx) * bar
            for f in notes {
                scheduleOsc(freq: f, delay: t, duration: bar * 0.92, gain: 0.025)
            }
        }

        // Arpeggio
        let arp = [0, 3, 5, 3, 4, 7, 5, 4]
        for (i, n) in arp.enumerated() {
            scheduleOsc(freq: P[n] * 2, delay: Double(i) * beat, duration: beat * 0.55, gain: 0.014)
        }
        let arp2 = [3, 5, 7, 5, 4, 2, 3, 0]
        for (i, n) in arp2.enumerated() {
            scheduleOsc(freq: P[n] * 2, delay: 2 * bar + Double(i) * beat, duration: beat * 0.55, gain: 0.011)
        }

        // Sub-bass
        scheduleOsc(freq: P[0] / 2, delay: 0, duration: bar * 2 * 0.9, gain: 0.035)
        scheduleOsc(freq: P[3] / 2, delay: bar * 2, duration: bar * 2 * 0.9, gain: 0.035)

        let loopLen = bar * 4
        musicTimer = Timer.scheduledTimer(withTimeInterval: loopLen - 0.3, repeats: false) { [weak self] _ in
            self?.musicTimer = nil
            guard let self = self, !self.isMuted, self.engine.isRunning else { return }
            self.scheduleLoop()
        }
    }

    // MARK: - Ambience

    func startAmbience() {
        guard engine.isRunning, !isAmbiencePlaying else { return }
        isAmbiencePlaying = true
        scheduleCosmicPing()
    }

    func stopAmbience() {
        isAmbiencePlaying = false
        ambienceTimer?.invalidate()
        ambienceTimer = nil
    }

    private func scheduleCosmicPing() {
        guard isAmbiencePlaying else { return }
        let delay = 4.0 + Double.random(in: 0...9)
        ambienceTimer = Timer.scheduledTimer(withTimeInterval: delay, repeats: false) { [weak self] _ in
            guard let self = self, self.isAmbiencePlaying, self.engine.isRunning else { return }
            let freq = Float.random(in: 1200...3600)
            self.playTone(freq: freq, duration: 0.8, gain: 0.02)
            self.playTone(freq: freq * 1.5, duration: 0.5, gain: 0.01)
            self.scheduleCosmicPing()
        }
    }

    // MARK: - SFX

    func playClick() {
        playTone(freq: 1200, duration: 0.05, gain: 0.18)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.03) { [weak self] in
            self?.playTone(freq: 800, duration: 0.04, gain: 0.09)
        }
    }

    func playPlace(player: Player) {
        let base: Float = player == .x ? 660 : 440
        playTone(freq: base, duration: 0.18, gain: 0.22)
        playTone(freq: base * 1.5, duration: 0.10, gain: 0.07)
        playNoiseBurst(duration: 0.08, centerFreq: player == .x ? 3000 : 1500, gain: 0.18)
    }

    func playHover() {
        playTone(freq: 2200, duration: 0.03, gain: 0.05)
    }

    func playWin(player: Player) {
        let base: Float = player == .x ? 523.25 : 440.0
        let chords: [(dt: Double, notes: [Float], dur: Double)] = [
            (0.00, [base, base * 1.25, base * 1.5], 0.25),
            (0.28, [base * 1.12, base * 1.40, base * 1.68], 0.25),
            (0.56, [base * 1.25, base * 1.5, base * 2.0], 0.25),
            (0.84, [base * 1.5, base * 1.88, base * 2.0, base * 2.5], 1.5)
        ]
        for chord in chords {
            for f in chord.notes {
                scheduleOsc(freq: f, delay: chord.dt, duration: chord.dur, gain: 0.12)
                scheduleOsc(freq: f * 2, delay: chord.dt + 0.01, duration: chord.dur * 0.4, gain: 0.025)
            }
        }
        let mults: [Float] = [1, 1.25, 1.5, 1.68, 2.0, 2.25, 2.5, 3.0]
        for (i, mult) in mults.enumerated() {
            scheduleOsc(freq: base * mult, delay: 0.84 + Double(i) * 0.08, duration: 0.45, gain: 0.06)
        }
    }

    func playDraw() {
        scheduleOsc(freq: 220.0, delay: 0, duration: 0.8, gain: 0.12)
        scheduleOsc(freq: 261.63, delay: 0.1, duration: 0.7, gain: 0.08)
        scheduleOsc(freq: 311.13, delay: 0.2, duration: 0.6, gain: 0.06)
    }

    func playRestart() {
        // Ascending whoosh via rapid tone sweep
        for i in 0..<8 {
            let freq = 200 + Float(i) * 175
            scheduleOsc(freq: freq, delay: Double(i) * 0.03, duration: 0.06, gain: 0.15 - Float(i) * 0.015)
        }
    }

    func playTurnChange(player: Player) {
        let f1: Float = player == .x ? 880 : 698
        let f2: Float = player == .x ? 1047 : 880
        playTone(freq: f1, duration: 0.08, gain: 0.07)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.08) { [weak self] in
            self?.playTone(freq: f2, duration: 0.08, gain: 0.07)
        }
    }

    func playBoardEntrance() {
        // Deep sub impact
        for i in 0..<6 {
            let freq = 80.0 - Float(i) * 8
            scheduleOsc(freq: freq, delay: Double(i) * 0.05, duration: 0.3, gain: 0.28 - Float(i) * 0.04)
        }
        scheduleOsc(freq: 440, delay: 0.1, duration: 0.8, gain: 0.07)
        scheduleOsc(freq: 660, delay: 0.2, duration: 0.6, gain: 0.04)
    }

    // MARK: - Low-Level Synthesis

    private func playTone(freq: Float, duration: Double, gain: Float) {
        guard audioEnabled, engine.isRunning else { return }
        let format = engine.mainMixerNode.outputFormat(forBus: 0)
        let sampleRate = Float(format.sampleRate)
        let frameCount = AVAudioFrameCount(sampleRate * Float(duration))
        guard frameCount > 0 else { return }

        audioQueue.async { [weak self] in
            guard let self = self, self.engine.isRunning else { return }
            guard let buffer = AVAudioPCMBuffer(pcmFormat: format,
                                                frameCapacity: frameCount) else { return }
            buffer.frameLength = frameCount

            if let channelData = buffer.floatChannelData {
                let channelCount = Int(buffer.format.channelCount)
                for frame in 0..<Int(frameCount) {
                    let t = Float(frame) / sampleRate
                    let envelope = gain * max(0, 1 - t / Float(duration))
                    let sample = sin(2 * .pi * freq * t) * envelope
                    for ch in 0..<channelCount {
                        channelData[ch][frame] = sample
                    }
                }
            }

            DispatchQueue.main.async { [weak self] in
                guard let self = self, self.engine.isRunning else { return }
                let player = AVAudioPlayerNode()
                self.engine.attach(player)
                self.engine.connect(player, to: self.mixer, format: buffer.format)
                player.scheduleBuffer(buffer) { [weak self] in
                    DispatchQueue.main.async {
                        guard let self = self else { return }
                        if self.engine.isRunning {
                            self.engine.detach(player)
                        }
                    }
                }
                player.play()
            }
        }
    }

    private func scheduleOsc(freq: Float, delay: Double, duration: Double, gain: Float) {
        if delay < 0.01 {
            playTone(freq: freq, duration: duration, gain: gain)
        } else {
            DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
                self?.playTone(freq: freq, duration: duration, gain: gain)
            }
        }
    }

    private func playNoiseBurst(duration: Double, centerFreq: Float, gain: Float) {
        guard audioEnabled, engine.isRunning else { return }
        let format = engine.mainMixerNode.outputFormat(forBus: 0)
        let sampleRate = Float(format.sampleRate)
        let frameCount = AVAudioFrameCount(sampleRate * Float(duration))
        guard frameCount > 0 else { return }

        audioQueue.async { [weak self] in
            guard let self = self, self.engine.isRunning else { return }
            guard let buffer = AVAudioPCMBuffer(pcmFormat: format,
                                                frameCapacity: frameCount) else { return }
            buffer.frameLength = frameCount

            if let channelData = buffer.floatChannelData {
                let channelCount = Int(buffer.format.channelCount)
                for frame in 0..<Int(frameCount) {
                    let t = Float(frame) / sampleRate
                    let envelope = gain * max(0, 1 - t / Float(duration))
                    let noise = Float.random(in: -1...1)
                    let shaped = noise * sin(2 * .pi * centerFreq * t) * envelope
                    for ch in 0..<channelCount {
                        channelData[ch][frame] = shaped
                    }
                }
            }

            DispatchQueue.main.async { [weak self] in
                guard let self = self, self.engine.isRunning else { return }
                let player = AVAudioPlayerNode()
                self.engine.attach(player)
                self.engine.connect(player, to: self.mixer, format: buffer.format)
                player.scheduleBuffer(buffer) { [weak self] in
                    DispatchQueue.main.async {
                        guard let self = self else { return }
                        if self.engine.isRunning {
                            self.engine.detach(player)
                        }
                    }
                }
                player.play()
            }
        }
    }
}
