import SwiftUI
import SceneKit

// MARK: - SceneKit View

struct SceneKitView: UIViewRepresentable {
    let scene: GameScene
    let onTap: (Int) -> Void

    func makeUIView(context: Context) -> SCNView {
        let view = SCNView()
        view.scene = scene
        view.backgroundColor = .black
        view.antialiasingMode = .multisampling4X
        view.allowsCameraControl = false
        view.pointOfView = scene.cameraNode
        view.autoenablesDefaultLighting = false

        let tap = UITapGestureRecognizer(target: context.coordinator,
                                          action: #selector(Coordinator.handleTap(_:)))
        view.addGestureRecognizer(tap)

        return view
    }

    func updateUIView(_ uiView: SCNView, context: Context) {
        let currentSize = uiView.bounds.size
        if currentSize != context.coordinator.lastSize {
            context.coordinator.lastSize = currentSize
            scene.updateCameraForSize(currentSize)
        }
    }

    func makeCoordinator() -> Coordinator {
        Coordinator(scene: scene, onTap: onTap)
    }

    final class Coordinator: NSObject {
        let scene: GameScene
        let onTap: (Int) -> Void
        var lastSize: CGSize = .zero

        init(scene: GameScene, onTap: @escaping (Int) -> Void) {
            self.scene = scene
            self.onTap = onTap
        }

        @objc func handleTap(_ gesture: UITapGestureRecognizer) {
            guard let view = gesture.view as? SCNView else { return }
            let location = gesture.location(in: view)
            let hits = view.hitTest(location, options: [
                .searchMode: SCNHitTestSearchMode.all.rawValue
            ])
            if let idx = scene.cellIndex(from: hits) {
                onTap(idx)
            }
        }
    }
}

// MARK: - Content View

struct ContentView: View {
    @StateObject private var game = GameLogic()
    private let scene = GameScene()
    private let audio = AudioManager.shared
    @State private var isMuted = false
    @State private var audioStarted = false
    @State private var isAnimating = false

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()

            SceneKitView(scene: scene) { index in
                handleTap(index)
            }
            .ignoresSafeArea()
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("3D Tic-Tac-Toe Game Board")
            .accessibilityHint("Tap cells to place your piece")

            VStack {
                // Top HUD
                HStack(spacing: 20) {
                    scoreCard(label: "X", value: game.scores["X"] ?? 0, color: .cyan)
                    scoreCard(label: "DRAW", value: game.scores["draw"] ?? 0, color: .gray)
                    scoreCard(label: "O", value: game.scores["O"] ?? 0, color: .pink)
                }
                .padding(.top, 60)

                // Turn / Status
                if let result = game.result {
                    statusBanner(for: result)
                        .transition(.scale.combined(with: .opacity))
                } else {
                    turnIndicator
                        .transition(.opacity)
                }

                Spacer()

                // Bottom buttons
                HStack(spacing: 16) {
                    if game.isGameOver {
                        Button {
                            audio.playRestart()
                            scene.resetBoard()
                            game.reset()
                        } label: {
                            Label("New Game", systemImage: "arrow.counterclockwise")
                                .font(.headline)
                                .padding(.horizontal, 24)
                                .padding(.vertical, 12)
                                .background(.ultraThinMaterial)
                                .clipShape(Capsule())
                        }
                        .transition(.scale)
                    }

                    Button {
                        isMuted = audio.toggleMute()
                    } label: {
                        Image(systemName: isMuted ? "speaker.slash.fill" : "speaker.wave.2.fill")
                            .font(.title2)
                            .padding(12)
                            .background(.ultraThinMaterial)
                            .clipShape(Circle())
                    }
                    .accessibilityLabel(isMuted ? "Unmute" : "Mute")
                }
                .padding(.bottom, 40)
            }
        }
        .animation(.easeInOut(duration: 0.3), value: game.result != nil)
        .animation(.easeInOut(duration: 0.3), value: game.isGameOver)
        .statusBarHidden()
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.didBecomeActiveNotification)) { _ in
            if audioStarted && !isMuted {
                audio.resume()
                audio.startMusic()
                audio.startAmbience()
            }
        }
    }

    // MARK: - HUD Components

    private func scoreCard(label: String, value: Int, color: Color) -> some View {
        VStack(spacing: 4) {
            Text(label)
                .font(.caption.bold())
                .foregroundColor(color)
            Text("\(value)")
                .font(.title2.bold().monospacedDigit())
                .foregroundColor(.white)
        }
        .frame(width: 70, height: 60)
        .background(.ultraThinMaterial)
        .clipShape(RoundedRectangle(cornerRadius: 12))
    }

    private var turnIndicator: some View {
        HStack(spacing: 8) {
            Circle()
                .fill(game.currentPlayer == .x ? Color.cyan : Color.pink)
                .frame(width: 12, height: 12)
            Text("Player \(game.currentPlayer.rawValue)'s Turn")
                .font(.headline)
                .foregroundColor(.white)
        }
        .padding(.horizontal, 20)
        .padding(.vertical, 10)
        .background(.ultraThinMaterial)
        .clipShape(Capsule())
        .padding(.top, 8)
    }

    private func statusBanner(for result: GameResult) -> some View {
        let text: String
        let color: Color
        switch result {
        case .win(let player, _):
            text = "\(player.rawValue) Wins!"
            color = player == .x ? .cyan : .pink
        case .draw:
            text = "It's a Draw!"
            color = .gray
        }

        return Text(text)
            .font(.title.bold())
            .foregroundColor(color)
            .padding(.horizontal, 24)
            .padding(.vertical, 12)
            .background(.ultraThinMaterial)
            .clipShape(Capsule())
            .padding(.top, 8)
    }

    // MARK: - Interaction

    private func handleTap(_ index: Int) {
        startAudioIfNeeded()

        guard !game.isGameOver, !isAnimating else { return }
        let player = game.currentPlayer
        let moved = game.makeMove(at: index)
        guard moved else { return }

        isAnimating = true
        scene.placePiece(at: index, player: player)
        audio.playPlace(player: player)

        if let result = game.result {
            switch result {
            case .win(let winner, let line):
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                    scene.showWinLine(indices: line, player: winner)
                    isAnimating = false
                }
                audio.playWin(player: winner)
            case .draw:
                audio.playDraw()
                isAnimating = false
            }
        } else {
            audio.playTurnChange(player: game.currentPlayer)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.7) {
                isAnimating = false
            }
        }
    }

    private func startAudioIfNeeded() {
        guard !audioStarted else { return }
        audioStarted = true
        audio.resume()
        audio.startMusic()
        audio.startAmbience()
    }
}

#Preview {
    ContentView()
}
