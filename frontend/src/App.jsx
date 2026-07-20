import { useState } from 'react'
import Lobby from './Lobby'
import GameRoom from './GameRoom'

function App() {
  const [view, setView] = useState(localStorage.getItem('spy_view') || 'lobby')
  const [playerId, setPlayerId] = useState(localStorage.getItem('spy_player_id'))
  const [roomId, setRoomId] = useState(localStorage.getItem('spy_room_id'))
  const [playerName, setPlayerName] = useState(localStorage.getItem('spy_name') || '')

  const handleJoinRoom = (rid, pid) => {
    localStorage.setItem('spy_view', 'game')
    localStorage.setItem('spy_player_id', pid)
    localStorage.setItem('spy_room_id', rid)
    setRoomId(rid)
    setPlayerId(pid)
    setView('game')
  }

  const handleLeave = () => {
    localStorage.removeItem('spy_view')
    localStorage.removeItem('spy_player_id')
    localStorage.removeItem('spy_room_id')
    setRoomId(null)
    setPlayerId(null)
    setView('lobby')
  }

  if (view === 'game' && roomId && playerId) {
    return <GameRoom roomId={roomId} playerId={playerId} playerName={playerName} onLeave={handleLeave} />
  }

  return <Lobby onJoinRoom={handleJoinRoom} playerName={playerName} setPlayerName={setPlayerName} />
}

export default App
