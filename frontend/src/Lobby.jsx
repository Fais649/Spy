import { useState, useEffect } from 'react'

export default function Lobby({ onJoinRoom, playerName, setPlayerName }) {
  const [rooms, setRooms] = useState([])
  const [createName, setCreateName] = useState('')
  const [createPassword, setCreatePassword] = useState('')
  const [joinPassword, setJoinPassword] = useState({})
  const [error, setError] = useState('')
  const [tab, setTab] = useState('join')

  useEffect(() => { fetchRooms() }, [])

  async function fetchRooms() {
    try {
      const res = await fetch('/api/rooms')
      setRooms(await res.json())
    } catch {}
  }

  async function handleCreate() {
    if (!createName.trim()) return
    if (!playerName.trim()) { setError('Enter your name first'); return }
    const params = new URLSearchParams({ name: createName.trim(), is_public: 'true' })
    if (createPassword) params.set('password', createPassword)
    const res = await fetch(`/api/rooms?${params}`, { method: 'POST' })
    const room = await res.json()
    handleJoin(room.room_id)
  }

  async function handleJoin(rid) {
    if (!playerName.trim()) { setError('Enter your name first'); return }
    localStorage.setItem('spy_name', playerName.trim())
    const pw = joinPassword[rid] || ''
    const params = new URLSearchParams({ player_name: playerName.trim() })
    if (pw) params.set('password', pw)
    const res = await fetch(`/api/rooms/${rid}/join?${params}`, { method: 'POST' })
    if (!res.ok) { setError('Could not join room'); return }
    const data = await res.json()
    onJoinRoom(rid, data.player_id)
  }

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-[#c0c0d0] font-mono p-6 overflow-hidden max-w-full">
      <div className="max-w-2xl mx-auto">
        <h1 className="text-4xl font-bold text-center mb-2 text-[#00ff88] tracking-widest glitch" data-text="SPY">SPY</h1>
        <p className="text-center text-sm text-[#606080] mb-8">can you spot the AI?</p>

        <div className="mb-6">
          <input
            className="w-full bg-[#12121a] border border-[#2a2a3a] px-4 py-2 outline-none focus:border-[#00ff88]"
            placeholder="Your display name"
            value={playerName}
            onChange={e => setPlayerName(e.target.value)}
          />
        </div>

        {error && <p className="text-[#ff4466] text-sm mb-4">{error}</p>}

        <div className="flex gap-2 mb-4">
          <button onClick={() => setTab('join')} className={`px-4 py-2 text-sm border ${tab === 'join' ? 'border-[#00ff88] text-[#00ff88]' : 'border-[#2a2a3a] text-[#606080]'}`}>Join Room</button>
          <button onClick={() => setTab('create')} className={`px-4 py-2 text-sm border ${tab === 'create' ? 'border-[#00ff88] text-[#00ff88]' : 'border-[#2a2a3a] text-[#606080]'}`}>Create Room</button>
          <button onClick={fetchRooms} className="ml-auto px-4 py-2 text-sm border border-[#2a2a3a] text-[#606080] hover:text-[#00ff88]">Refresh</button>
        </div>

        {tab === 'create' && (
          <div className="bg-[#12121a] border border-[#2a2a3a] p-4 mb-6 space-y-3">
            <input className="w-full bg-[#0a0a0f] border border-[#2a2a3a] px-3 py-2 outline-none focus:border-[#00ff88]" placeholder="Room name" value={createName} onChange={e => setCreateName(e.target.value)} />
            <input className="w-full bg-[#0a0a0f] border border-[#2a2a3a] px-3 py-2 outline-none focus:border-[#00ff88]" placeholder="Password (optional)" type="password" value={createPassword} onChange={e => setCreatePassword(e.target.value)} />
            <button onClick={handleCreate} className="w-full py-2 bg-[#00ff88] text-[#0a0a0f] font-bold tracking-wider hover:bg-[#00cc6a]">CREATE ROOM</button>
          </div>
        )}

        {tab === 'join' && (
          <div className="space-y-2">
            {rooms.length === 0 && <p className="text-[#606080] text-sm text-center py-8">no public rooms — create one!</p>}
            {rooms.map(r => (
              <div key={r.id} className="bg-[#12121a] border border-[#2a2a3a] p-4 flex items-center justify-between">
                <div>
                  <span className="text-[#c0c0d0]">{r.name}</span>
                  <span className="text-[#606080] text-xs ml-3">{r.player_count} player{r.player_count !== 1 ? 's' : ''}</span>
                  {r.has_password && <span className="text-[#ffaa44] text-xs ml-2">🔒</span>}
                </div>
                <div className="flex gap-2">
                  {r.has_password && (
                    <input
                      className="w-28 bg-[#0a0a0f] border border-[#2a2a3a] px-2 py-1 text-xs outline-none"
                      type="password" placeholder="password"
                      value={joinPassword[r.id] || ''}
                      onChange={e => setJoinPassword({ ...joinPassword, [r.id]: e.target.value })}
                    />
                  )}
                  <button onClick={() => handleJoin(r.id)} className="px-4 py-1 text-sm border border-[#00ff88] text-[#00ff88] hover:bg-[#00ff88] hover:text-[#0a0a0f]">JOIN</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <style>{`
        .glitch::before, .glitch::after {
          content: attr(data-text);
          position: absolute;
          width: 100%;
          left: 0;
        }
        .glitch::before { animation: glitch1 2s infinite; clip-path: inset(20% 0 60% 0); color: #ff0088; }
        .glitch::after { animation: glitch2 2s infinite; clip-path: inset(60% 0 20% 0); color: #00ffff; }
        @keyframes glitch1 {
          0%, 100% { transform: translate(0); }
          20% { transform: translate(-2px, 2px); }
          40% { transform: translate(2px, -1px); }
          60% { transform: translate(-1px, 1px); }
          80% { transform: translate(1px, -2px); }
        }
        @keyframes glitch2 {
          0%, 100% { transform: translate(0); }
          15% { transform: translate(2px, -2px); }
          30% { transform: translate(-2px, 1px); }
          45% { transform: translate(1px, -1px); }
          60% { transform: translate(-1px, 2px); }
          75% { transform: translate(2px, 1px); }
        }
      `}</style>
    </div>
  )
}
