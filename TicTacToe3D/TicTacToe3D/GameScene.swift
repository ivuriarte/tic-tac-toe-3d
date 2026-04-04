import SceneKit
import simd

// MARK: - Colors

struct GameColors {
    static let x     = UIColor(red: 0, green: 0.898, blue: 1, alpha: 1)        // #00E5FF
    static let o     = UIColor(red: 1, green: 0.251, blue: 0.506, alpha: 1)    // #FF4081
    static let board = UIColor(red: 0.102, green: 0.102, blue: 0.180, alpha: 1) // #1A1A2E
    static let grid  = UIColor(red: 0.227, green: 0.227, blue: 0.361, alpha: 1) // #3A3A5C
    static let bg    = UIColor(red: 0.039, green: 0.039, blue: 0.102, alpha: 1) // #0A0A1A
}

// MARK: - Constants

private let cellSize: Float = 2.0
private let gap: Float      = 0.25
private let boardY: Float   = 0.0

// MARK: - Game Scene

final class GameScene: SCNScene {

    let cameraNode   = SCNNode()
    private let boardNode    = SCNNode()
    private var cellNodes:  [SCNNode] = []
    private var pieceNodes: [SCNNode] = []
    private var winLineNode: SCNNode?
    private var starsNode:   SCNNode?
    private var particlesNode: SCNNode?
    private var celebrationNodes: [SCNNode] = []

    var onCellTapped: ((Int) -> Void)?

    override init() {
        super.init()
        setup()
    }

    required init?(coder: NSCoder) {
        super.init(coder: coder)
        setup()
    }

    deinit {
        starsNode?.removeAllActions()
        particlesNode?.removeAllActions()
        boardNode.enumerateChildNodes { node, _ in
            node.removeAllActions()
        }
    }

    // MARK: - Setup

    private func setup() {
        background.contents = GameColors.bg
        setupCamera()
        setupLighting()
        setupStarfield()
        setupParticles()
        buildBoard()
        animateBoardEntrance()
    }

    private func setupCamera() {
        let camera = SCNCamera()
        camera.fieldOfView = 60
        camera.zNear = 0.1
        camera.zFar = 200
        camera.wantsHDR = true
        camera.bloomIntensity = 0.7
        camera.bloomThreshold = 0.8
        camera.bloomBlurRadius = 6
        camera.wantsExposureAdaptation = false
        cameraNode.camera = camera
        cameraNode.position = SCNVector3(0, 12, 16)
        cameraNode.look(at: SCNVector3Zero)
        rootNode.addChildNode(cameraNode)
    }

    /// Adjust camera distance so the board fits the screen at any aspect ratio.
    func updateCameraForSize(_ size: CGSize) {
        guard size.width > 0, size.height > 0 else { return }
        let aspect = Float(size.width / size.height)
        // The board spans ~7.5 units wide. We compute the camera Z distance
        // needed to fit it at the given FOV and aspect ratio.
        let boardHalfWidth: Float = 4.0  // board half-width with some padding
        let fovRad = Float(cameraNode.camera?.fieldOfView ?? 60) * .pi / 180
        let hFovRad: Float
        if aspect < 1 {
            // Portrait: horizontal FOV is narrower than vertical
            hFovRad = 2 * atan(tan(fovRad / 2) * aspect)
        } else {
            hFovRad = fovRad
        }
        let z = boardHalfWidth / tan(hFovRad / 2)
        // Clamp to reasonable range
        let clampedZ = min(max(z, 10), 30)
        let y: Float = clampedZ * 0.7  // maintain a nice viewing angle
        cameraNode.position = SCNVector3(0, y, clampedZ)
        cameraNode.look(at: SCNVector3Zero)
    }

    private func setupLighting() {
        // Ambient
        let ambient = SCNNode()
        ambient.light = SCNLight()
        ambient.light!.type = .ambient
        ambient.light!.color = UIColor(red: 0.25, green: 0.25, blue: 0.38, alpha: 1)
        ambient.light!.intensity = 350
        rootNode.addChildNode(ambient)

        // Main directional
        let main = SCNNode()
        main.light = SCNLight()
        main.light!.type = .directional
        main.light!.color = UIColor.white
        main.light!.intensity = 1200
        main.position = SCNVector3(5, 12, 7)
        main.look(at: SCNVector3Zero)
        rootNode.addChildNode(main)

        // Fill
        let fill = SCNNode()
        fill.light = SCNLight()
        fill.light!.type = .directional
        fill.light!.color = UIColor(red: 0.4, green: 0.4, blue: 0.73, alpha: 1)
        fill.light!.intensity = 400
        fill.position = SCNVector3(-5, 5, -5)
        fill.look(at: SCNVector3Zero)
        rootNode.addChildNode(fill)

        // Rim lights (X cyan, O pink)
        let rimX = SCNNode()
        rimX.light = SCNLight()
        rimX.light!.type = .omni
        rimX.light!.color = GameColors.x
        rimX.light!.intensity = 200
        rimX.light!.attenuationEndDistance = 30
        rimX.position = SCNVector3(-6, 4, -6)
        rootNode.addChildNode(rimX)

        let rimO = SCNNode()
        rimO.light = SCNLight()
        rimO.light!.type = .omni
        rimO.light!.color = GameColors.o
        rimO.light!.intensity = 200
        rimO.light!.attenuationEndDistance = 30
        rimO.position = SCNVector3(6, 4, 6)
        rootNode.addChildNode(rimO)
    }

    // MARK: - Starfield

    private func setupStarfield() {
        let count = 2000
        var positions: [SCNVector3] = []
        for _ in 0..<count {
            let r = Float.random(in: 40...100)
            let theta = Float.random(in: 0...(2 * .pi))
            let phi = acos(Float.random(in: -1...1))
            positions.append(SCNVector3(
                r * sin(phi) * cos(theta),
                r * sin(phi) * sin(theta),
                r * cos(phi)))
        }

        let source = SCNGeometrySource(vertices: positions)
        let indices = Array(0..<Int32(count))
        let element = SCNGeometryElement(indices: indices, primitiveType: .point)
        element.pointSize = 1.5
        element.minimumPointScreenSpaceRadius = 1
        element.maximumPointScreenSpaceRadius = 3

        let geo = SCNGeometry(sources: [source], elements: [element])
        let mat = SCNMaterial()
        mat.diffuse.contents = UIColor.white.withAlphaComponent(0.5)
        mat.lightingModel = .constant
        geo.materials = [mat]

        let node = SCNNode(geometry: geo)
        rootNode.addChildNode(node)
        starsNode = node

        // Slow rotation
        let rotate = SCNAction.repeatForever(SCNAction.rotateBy(x: 0, y: CGFloat.pi * 2, z: 0, duration: 800))
        node.runAction(rotate)
    }

    // MARK: - Floating Particles

    private func setupParticles() {
        let system = SCNParticleSystem()
        system.particleColor = GameColors.x
        system.particleColorVariation = SCNVector4(0, 0.5, 0.5, 0)
        system.particleSize = 0.07
        system.particleSizeVariation = 0.03
        system.birthRate = 8
        system.particleLifeSpan = 20
        system.emitterShape = SCNBox(width: 25, height: 12, length: 25, chamferRadius: 0)
        system.blendMode = .additive
        system.isAffectedByGravity = false
        system.speedFactor = 0.05

        let node = SCNNode()
        node.addParticleSystem(system)
        rootNode.addChildNode(node)
        particlesNode = node
    }

    // MARK: - Board

    private func buildBoard() {
        let totalSize = cellSize * 3 + gap * 2
        rootNode.addChildNode(boardNode)

        // Base platform
        let baseGeo = SCNBox(width: CGFloat(totalSize + 0.6), height: 0.12,
                             length: CGFloat(totalSize + 0.6), chamferRadius: 0.02)
        let baseMat = SCNMaterial()
        baseMat.diffuse.contents = GameColors.board
        baseMat.metalness.contents = NSNumber(value: 0.75)
        baseMat.roughness.contents = NSNumber(value: 0.25)
        baseGeo.materials = [baseMat]
        let base = SCNNode(geometry: baseGeo)
        base.position = SCNVector3(0, boardY - 0.12, 0)
        boardNode.addChildNode(base)

        // Glowing edge
        let edgeGeo = SCNBox(width: CGFloat(totalSize + 0.7), height: 0.04,
                             length: CGFloat(totalSize + 0.7), chamferRadius: 0.01)
        let edgeMat = SCNMaterial()
        edgeMat.diffuse.contents = UIColor(red: 0.165, green: 0.165, blue: 0.29, alpha: 1)
        edgeMat.emission.contents = UIColor(red: 0.165, green: 0.165, blue: 0.29, alpha: 1)
        edgeMat.emission.intensity = 0.4
        edgeMat.metalness.contents = NSNumber(value: 1.0)
        edgeMat.roughness.contents = NSNumber(value: 0.0)
        edgeGeo.materials = [edgeMat]
        let edge = SCNNode(geometry: edgeGeo)
        edge.position = SCNVector3(0, boardY - 0.05, 0)
        boardNode.addChildNode(edge)

        // Grid lines
        let halfSize = totalSize / 2
        let gridMat = SCNMaterial()
        gridMat.diffuse.contents = GameColors.grid
        gridMat.emission.contents = GameColors.grid
        gridMat.emission.intensity = 0.2
        gridMat.metalness.contents = NSNumber(value: 0.9)
        gridMat.roughness.contents = NSNumber(value: 0.1)

        for i in 1...2 {
            let pos = -halfSize + Float(i) * (cellSize + gap) - gap / 2

            let vGeo = SCNBox(width: CGFloat(gap * 0.5), height: 0.18,
                              length: CGFloat(totalSize), chamferRadius: 0)
            vGeo.materials = [gridMat]
            let vLine = SCNNode(geometry: vGeo)
            vLine.position = SCNVector3(pos, boardY, 0)
            boardNode.addChildNode(vLine)

            let hGeo = SCNBox(width: CGFloat(totalSize), height: 0.18,
                              length: CGFloat(gap * 0.5), chamferRadius: 0)
            hGeo.materials = [hGeo.materials.first ?? gridMat]
            hGeo.materials = [gridMat]
            let hLine = SCNNode(geometry: hGeo)
            hLine.position = SCNVector3(0, boardY, pos)
            boardNode.addChildNode(hLine)
        }

        // Intersection dots
        for i in 1...2 {
            for j in 1...2 {
                let x = -halfSize + Float(i) * (cellSize + gap) - gap / 2
                let z = -halfSize + Float(j) * (cellSize + gap) - gap / 2
                let dotGeo = SCNCylinder(radius: 0.12, height: 0.22)
                dotGeo.materials = [gridMat]
                let dot = SCNNode(geometry: dotGeo)
                dot.position = SCNVector3(x, boardY, z)
                boardNode.addChildNode(dot)
            }
        }

        // Interactive cells (invisible planes for hit testing)
        for row in 0..<3 {
            for col in 0..<3 {
                let x = Float(col - 1) * (cellSize + gap)
                let z = Float(row - 1) * (cellSize + gap)
                let cellGeo = SCNPlane(width: CGFloat(cellSize * 0.88),
                                       height: CGFloat(cellSize * 0.88))
                let cellMat = SCNMaterial()
                cellMat.diffuse.contents = UIColor.clear
                cellMat.isDoubleSided = true
                cellGeo.materials = [cellMat]
                let cell = SCNNode(geometry: cellGeo)
                cell.eulerAngles.x = -.pi / 2
                cell.position = SCNVector3(x, boardY + 0.07, z)
                cell.name = "cell_\(row * 3 + col)"
                boardNode.addChildNode(cell)
                cellNodes.append(cell)
            }
        }
    }

    // MARK: - Board Entrance

    private func animateBoardEntrance() {
        boardNode.position = SCNVector3(0, -5, 0)
        boardNode.scale = SCNVector3(0.01, 0.01, 0.01)

        SCNTransaction.begin()
        SCNTransaction.animationDuration = 1.4
        SCNTransaction.animationTimingFunction =
            CAMediaTimingFunction(controlPoints: 0.175, 0.885, 0.32, 1.275)
        boardNode.position = SCNVector3(0, 0, 0)
        boardNode.scale = SCNVector3(1, 1, 1)
        SCNTransaction.commit()
    }

    // MARK: - Piece Creation

    func placePiece(at index: Int, player: Player) {
        let col = index % 3
        let row = index / 3
        let x = Float(col - 1) * (cellSize + gap)
        let z = Float(row - 1) * (cellSize + gap)

        let piece = player == .x ? createXPiece() : createOPiece()
        piece.position = SCNVector3(x, boardY + 5, z)
        piece.scale = SCNVector3(0.01, 0.01, 0.01)
        piece.name = "piece_\(index)"
        boardNode.addChildNode(piece)
        pieceNodes.append(piece)

        // Animate drop + scale
        SCNTransaction.begin()
        SCNTransaction.animationDuration = 0.65
        SCNTransaction.animationTimingFunction =
            CAMediaTimingFunction(name: .easeOut)
        piece.position.y = boardY + 0.3
        piece.scale = SCNVector3(1, 1, 1)
        SCNTransaction.commit()

        // Spin entrance
        let spin = player == .x
            ? SCNAction.rotateBy(x: 0, y: CGFloat.pi * 2, z: 0, duration: 0.75)
            : SCNAction.rotateBy(x: 0, y: -CGFloat.pi * 2, z: 0, duration: 0.75)
        spin.timingMode = .easeOut
        piece.runAction(spin)

        // Gentle idle rotation
        let idle = SCNAction.repeatForever(
            SCNAction.rotateBy(x: 0, y: 0.003, z: 0, duration: 1.0 / 60.0))
        piece.runAction(idle, forKey: "idle")
    }

    private func createXPiece() -> SCNNode {
        let group = SCNNode()
        let mat = SCNMaterial()
        mat.diffuse.contents = GameColors.x
        mat.emission.contents = GameColors.x
        mat.emission.intensity = 0.6
        mat.metalness.contents = NSNumber(value: 0.85)
        mat.roughness.contents = NSNumber(value: 0.12)

        let barGeo = SCNBox(width: 0.22, height: 0.4, length: 1.55, chamferRadius: 0.05)
        barGeo.materials = [mat]

        let bar1 = SCNNode(geometry: barGeo)
        bar1.eulerAngles.y = .pi / 4
        group.addChildNode(bar1)

        let bar2 = SCNNode(geometry: barGeo)
        bar2.eulerAngles.y = -.pi / 4
        group.addChildNode(bar2)

        // Rounded caps
        let capGeo = SCNSphere(radius: 0.14)
        capGeo.materials = [mat]
        let half: Float = 1.55 / 2 - 0.08
        for bar in [bar1, bar2] {
            let top = SCNNode(geometry: capGeo)
            top.position.z = half
            bar.addChildNode(top)
            let bot = SCNNode(geometry: capGeo)
            bot.position.z = -half
            bar.addChildNode(bot)
        }

        return group
    }

    private func createOPiece() -> SCNNode {
        let mat = SCNMaterial()
        mat.diffuse.contents = GameColors.o
        mat.emission.contents = GameColors.o
        mat.emission.intensity = 0.6
        mat.metalness.contents = NSNumber(value: 0.85)
        mat.roughness.contents = NSNumber(value: 0.12)

        let torus = SCNTorus(ringRadius: 0.58, pipeRadius: 0.14)
        torus.materials = [mat]

        let node = SCNNode(geometry: torus)
        return node
    }

    // MARK: - Win Line

    func showWinLine(indices: [Int], player: Player) {
        let positions = indices.map { i -> SCNVector3 in
            let col = i % 3
            let row = i / 3
            return SCNVector3(
                Float(col - 1) * (cellSize + gap),
                boardY + 0.45,
                Float(row - 1) * (cellSize + gap))
        }

        let start = positions[0]
        let end = positions[2]
        let dx = end.x - start.x
        let dz = end.z - start.z
        let distance = hypot(dx, dz)
        let len = distance + 1.2
        guard !len.isInfinite && !len.isNaN else { return }
        let midX = (start.x + end.x) / 2
        let midZ = (start.z + end.z) / 2
        let angle = -atan2(dz, dx)

        let color = player == .x ? GameColors.x : GameColors.o
        let mat = SCNMaterial()
        mat.diffuse.contents = color
        mat.emission.contents = color
        mat.emission.intensity = 2.5
        mat.metalness.contents = NSNumber(value: 1.0)
        mat.roughness.contents = NSNumber(value: 0.0)

        let geo = SCNCylinder(radius: 0.08, height: CGFloat(len))
        geo.materials = [mat]
        let line = SCNNode(geometry: geo)
        line.position = SCNVector3(midX, boardY + 0.5, midZ)
        line.eulerAngles = SCNVector3(0, Float(angle), .pi / 2)
        line.scale = SCNVector3(0.01, 0.01, 0.01)
        line.opacity = 0
        boardNode.addChildNode(line)
        winLineNode = line

        SCNTransaction.begin()
        SCNTransaction.animationDuration = 0.9
        SCNTransaction.animationTimingFunction =
            CAMediaTimingFunction(controlPoints: 0.175, 0.885, 0.32, 1.275)
        line.scale = SCNVector3(1.8, 1, 1.8)
        line.opacity = 1
        SCNTransaction.commit()

        // Animate winning pieces
        for (i, idx) in indices.enumerated() {
            guard let piece = pieceNodes.first(where: { $0.name == "piece_\(idx)" }) else { continue }
            piece.removeAction(forKey: "idle")
            let bob = SCNAction.sequence([
                SCNAction.wait(duration: Double(i) * 0.12),
                SCNAction.repeatForever(SCNAction.sequence([
                    SCNAction.moveBy(x: 0, y: 0.5, z: 0, duration: 0.8),
                    SCNAction.moveBy(x: 0, y: -0.5, z: 0, duration: 0.8)
                ]))
            ])
            bob.timingMode = .easeInEaseOut
            piece.runAction(bob, forKey: "bob")

            let winSpin = SCNAction.repeatForever(
                SCNAction.rotateBy(x: 0, y: CGFloat.pi * 2, z: 0, duration: 2.0))
            piece.runAction(winSpin, forKey: "winSpin")
        }

        // Celebration particles
        spawnCelebration(at: SCNVector3(midX, boardY + 0.5, midZ), color: color)
    }

    // MARK: - Celebration Particles

    private func spawnCelebration(at position: SCNVector3, color: UIColor) {
        let system = SCNParticleSystem()
        system.particleColor = color
        system.particleSize = 0.12
        system.particleSizeVariation = 0.06
        system.birthRate = 200
        system.emissionDuration = 0.5
        system.particleLifeSpan = 2.5
        system.particleLifeSpanVariation = 1.0
        system.spreadingAngle = 180
        system.emitterShape = SCNSphere(radius: 0.3)
        system.blendMode = .additive
        system.particleVelocity = 3
        system.particleVelocityVariation = 2
        system.isAffectedByGravity = true
        system.acceleration = SCNVector3(0, -2, 0)

        let node = SCNNode()
        node.position = position
        node.addParticleSystem(system)
        boardNode.addChildNode(node)
        celebrationNodes.append(node)

        // Remove after particles die
        DispatchQueue.main.asyncAfter(deadline: .now() + 4) { [weak self, weak node] in
            node?.removeFromParentNode()
            self?.celebrationNodes.removeAll { $0 === node }
        }
    }

    // MARK: - Reset

    func resetBoard() {
        // Animate pieces out
        for (i, piece) in pieceNodes.enumerated() {
            piece.removeAllActions()
            SCNTransaction.begin()
            SCNTransaction.animationDuration = 0.4 + Double(i) * 0.04
            SCNTransaction.completionBlock = { [weak piece] in
                DispatchQueue.main.async {
                    piece?.removeFromParentNode()
                }
            }
            piece.position.y = boardY + 6
            piece.scale = SCNVector3(0.01, 0.01, 0.01)
            SCNTransaction.commit()
        }
        pieceNodes.removeAll()

        // Remove win line
        if let line = winLineNode {
            SCNTransaction.begin()
            SCNTransaction.animationDuration = 0.3
            SCNTransaction.completionBlock = { [weak line] in
                DispatchQueue.main.async {
                    line?.removeFromParentNode()
                }
            }
            line.opacity = 0
            SCNTransaction.commit()
            winLineNode = nil
        }

        // Remove celebration particles
        for node in celebrationNodes {
            node.removeFromParentNode()
        }
        celebrationNodes.removeAll()
    }

    // MARK: - Hit Testing

    func cellIndex(from hitResults: [SCNHitTestResult]) -> Int? {
        for hit in hitResults {
            let node = hit.node
            if let name = node.name, name.hasPrefix("cell_"),
               let idx = Int(name.replacingOccurrences(of: "cell_", with: "")) {
                return idx
            }
        }
        return nil
    }
}
