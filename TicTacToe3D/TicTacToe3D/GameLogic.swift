import Foundation

// MARK: - Player & Cell

enum Player: String {
    case x = "X"
    case o = "O"

    var toggle: Player { self == .x ? .o : .x }
}

// MARK: - Game State

enum GameResult: Equatable {
    case win(Player, [Int])
    case draw
}

final class GameLogic: ObservableObject {

    static let winningLines: [[Int]] = [
        [0, 1, 2], [3, 4, 5], [6, 7, 8],
        [0, 3, 6], [1, 4, 7], [2, 5, 8],
        [0, 4, 8], [2, 4, 6]
    ]

    @Published private(set) var board: [Player?] = Array(repeating: nil, count: 9)
    @Published private(set) var currentPlayer: Player = .x
    @Published private(set) var result: GameResult?
    @Published var scores: [String: Int] = ["X": 0, "O": 0, "draw": 0]

    var isGameOver: Bool { result != nil }

    func makeMove(at index: Int) -> Bool {
        guard board[index] == nil, !isGameOver else { return false }
        board[index] = currentPlayer

        if let winLine = checkWin() {
            result = .win(currentPlayer, winLine)
            scores[currentPlayer.rawValue, default: 0] += 1
            return true
        }

        if board.allSatisfy({ $0 != nil }) {
            result = .draw
            scores["draw", default: 0] += 1
            return true
        }

        currentPlayer = currentPlayer.toggle
        return true
    }

    func reset() {
        board = Array(repeating: nil, count: 9)
        currentPlayer = .x
        result = nil
    }

    private func checkWin() -> [Int]? {
        for line in Self.winningLines {
            let a = line[0], b = line[1], c = line[2]
            if let p = board[a], p == board[b], p == board[c] {
                return line
            }
        }
        return nil
    }
}
