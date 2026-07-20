import { useState, useEffect, useRef } from 'react'

export default function GameRoom({ roomId, playerId, playerName, onLeave }) {
  const [players, setPlayers] = useState({})
  const [scores, setScores] = useState({})
  const [state, setState] = useState('lobby')
  const [askerId, setAskerId] = useState(null)
  const [question, setQuestion] = useState('')
  const [myAnswer, setMyAnswer] = useState('')
  const [answers, setAnswers] = useState([])
  const [timer, setTimer] = useState(0)
  const [votedFor, setVotedFor] = useState(null)
  const [roundResult, setRoundResult] = useState(null)
  const [winner, setWinner] = useState(null)
  const [askQ, setAskQ] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const ws = useRef(null)

  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const host = window.location.host
    ws.current = new WebSocket(`${protocol}//${host}/ws/${roomId}/${playerId}`)

    ws.current.onmessage = (e) => {
      const msg = JSON.parse(e.data)
      handleMessage(msg)
    }

    ws.current.onclose = () => {
      // auto-reconnect after 2s
      setTimeout(() => {
        const ws2 = new WebSocket(`${protocol}//${host}/ws/${roomId}/${playerId}`)
        ws2.onmessage = (e) => handleMessage(JSON.parse(e.data))
        ws.current = ws2
      }, 2000)
    }
    return () => ws.current?.close()
  }, [])

  function handleMessage(msg) {
    switch (msg.type) {
      case 'full_state':
        setPlayers(msg.players)
        setScores(msg.scores)
        setState(msg.state)
        setAskerId(msg.asker_id)
        setQuestion(msg.question)
        setWinner(msg.winner)
        if (msg.current_answers) setAnswers(msg.current_answers)
        break
      case 'player_joined':
      case 'player_left':
        setPlayers(msg.players)
        if (msg.scores) setScores(msg.scores)
        break
      case 'game_started':
        setState('asking')
        setAskerId(msg.asker_id)
        break
      case 'answering_phase':
        setQuestion(msg.question)
        setState('answering')
        setTimer(60)
        break
      case 'answer_received':
        setSubmitted(true)
        break
      case 'voting_phase':
        setAnswers(msg.answers)
        setState('voting')
        setTimer(0)
        break
      case 'vote_received':
        break
      case 'round_results':
        setRoundResult(msg)
        setScores(msg.scores)
        setState('results')
        if (msg.winner) setWinner(msg.winner)
        break
      case 'new_round':
        setRoundResult(null)
        setVotedFor(null)
        setMyAnswer('')
        setSubmitted(false)
        setAskQ('')
        setAnswers([])
        setQuestion('')
        setAskerId(msg.asker_id)
        setState('asking')
        break
      case 'error':
        alert(msg.message)
        break
    }
  }

  function startGame() {
    ws.current.send(JSON.stringify({ type: 'start_game' }))
  }

  function askQuestion() {
    ws.current.send(JSON.stringify({ type: 'ask_question', question: askQ.trim() }))
  }

  function submitAnswer() {
    ws.current.send(JSON.stringify({ type: 'submit_answer', answer: myAnswer.trim() }))
  }

  function vote(target) {
    setVotedFor(target)
    ws.current.send(JSON.stringify({ type: 'vote', target }))
  }

  function nextRound() {
    ws.current.send(JSON.stringify({ type: 'next_round' }))
  }

  // Countdown timer
  useEffect(() => {
    if (timer <= 0) return
    const interval = setInterval(() => {
      setTimer(t => { if (t <= 1) return 0; return t - 1 })
    }, 1000)
    return () => clearInterval(interval)
  }, [timer])

  const isAsker = playerId === askerId
  const playerList = Object.entries(players)

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-[#c0c0d0] font-mono p-6 overflow-hidden max-w-full">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8 border-b border-[#2a2a3a] pb-4">
          <div>
            <span className="text-[#00ff88] font-bold tracking-wider">SPY</span>
            <span className="text-[#606080] text-xs ml-3">{roomId.slice(0, 8)}...</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-xs text-[#606080]">{playerName}</span>
            <button onClick={onLeave} className="px-3 py-1 text-xs border border-[#ff4466] text-[#ff4466] hover:bg-[#ff4466] hover:text-[#0a0a0f]">LEAVE</button>
          </div>
        </div>

        {/* Scoreboard */}
        <div className="bg-[#12121a] border border-[#2a2a3a] p-3 mb-4">
          <div className="text-xs text-[#606080] mb-2">SCOREBOARD</div>
          <div className="flex flex-wrap gap-4">
            {playerList.map(([pid, name]) => (
              <div key={pid} className={`text-sm ${pid === askerId ? 'text-[#00ff88]' : 'text-[#c0c0d0]'} ${winner === pid ? 'animate-pulse' : ''}`}>
                <span className={pid === askerId ? 'text-[#00ff88]' : ''}>{name}</span>
                <span className="ml-2 text-[#ffaa44]">{scores[pid] || 0}</span>
                {winner === pid && <span className="ml-2 text-[#ffdd00]">👑</span>}
              </div>
            ))}
          </div>
        </div>

        {/* Game area */}
        {state === 'lobby' && (
          <div className="text-center py-16 space-y-4">
            <p className="text-[#606080]">waiting for players...</p>
            <p className="text-xs text-[#404060]">{playerList.length} connected</p>
            {playerList.length >= 2 && (
              <button onClick={startGame} className="px-8 py-3 bg-[#00ff88] text-[#0a0a0f] font-bold tracking-wider hover:bg-[#00cc6a]">START GAME</button>
            )}
          </div>
        )}

        {state === 'asking' && (
          <div className="text-center py-8 space-y-4">
            <div className="text-[#606080] text-sm mb-4">
              {isAsker ? 'your turn — ask a question' : `${players[askerId] || 'someone'} is thinking of a question...`}
            </div>
            {isAsker && (
              <div className="flex gap-2">
                <input
                  className="flex-1 bg-[#12121a] border border-[#2a2a3a] px-4 py-3 outline-none focus:border-[#00ff88]"
                  placeholder="Type your question..."
                  value={askQ}
                  onChange={e => setAskQ(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && askQuestion()}
                />
                <button onClick={askQuestion} className="px-6 py-3 bg-[#00ff88] text-[#0a0a0f] font-bold">ASK</button>
              </div>
            )}
          </div>
        )}

        {state === 'answering' && (
          <div className="text-center py-8 space-y-4">
            <div className="bg-[#12121a] border border-[#2a2a3a] p-4 mb-4">
              <div className="text-xs text-[#606080] mb-2">QUESTION</div>
              <div className="text-lg text-[#c0c0d0]">{question}</div>
            </div>
            {timer > 0 && <div className="text-3xl font-bold text-[#ffaa44]">{timer}s</div>}
            {!isAsker && (
              <div className="flex gap-2">
                <input
                  className="flex-1 bg-[#12121a] border border-[#2a2a3a] px-4 py-3 outline-none focus:border-[#00ff88] disabled:opacity-40"
                  placeholder="Your answer (5-10 words)..."
                  value={myAnswer}
                  disabled={submitted}
                  onChange={e => setMyAnswer(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && !submitted && submitAnswer()}
                />
                <button onClick={submitAnswer} disabled={submitted} className="px-6 py-3 bg-[#00ff88] text-[#0a0a0f] font-bold disabled:opacity-40">SEND</button>
              </div>
            )}
            {isAsker && <p className="text-[#606080] text-sm">waiting for answers...</p>}
          </div>
        )}

        {state === 'voting' && (
          <div className="text-center py-8 space-y-4">
            <div className="bg-[#12121a] border border-[#2a2a3a] p-4 mb-4">
              <div className="text-xs text-[#606080] mb-2">QUESTION</div>
              <div className="text-lg text-[#c0c0d0]">{question}</div>
            </div>
            <p className="text-sm text-[#ffaa44] mb-4">one of these answers is AI-generated — which one?</p>
            <div className="space-y-2">
              {answers.map((text, i) => (
                <button
                  key={i}
                  onClick={() => isAsker && vote(i.toString())}
                  disabled={!isAsker || votedFor !== null}
                  className={`w-full text-left bg-[#12121a] border p-4 ${
                    votedFor === i.toString() ? 'border-[#ffaa44] bg-[#1a1a2a]' : 'border-[#2a2a3a] hover:border-[#606080]'
                  } ${!isAsker ? 'cursor-default' : 'cursor-pointer'}`}
                >
                  <span className="text-xs text-[#606080]">Answer #{i + 1}</span>
                  <p className="text-[#c0c0d0] mt-1">{text}</p>
                </button>
              ))}
            </div>
            {!isAsker && <p className="text-[#606080] text-sm">waiting for the asker to vote...</p>}
            {votedFor && <p className="text-[#00ff88] text-sm">vote submitted</p>}
          </div>
        )}

        {state === 'results' && (
          <div className="text-center py-8 space-y-4">
            <div className="bg-[#12121a] border border-[#2a2a3a] p-4 mb-4">
              <div className="text-xs text-[#606080] mb-2">QUESTION</div>
              <div className="text-lg text-[#c0c0d0]">{question}</div>
            </div>
            <div className="bg-[#12121a] border border-[#2a2a3a] p-4 mb-4">
              <div className="text-xs text-[#606080] mb-2">ANSWERS</div>
              {roundResult?.answers?.map((a, i) => {
                const isAi = a.player_id === '__ai__'
                const displayName = isAi ? '🤖 AI' : players[a.player_id] || 'someone'
                return (
                  <div key={i} className={`py-2 border-b border-[#1a1a2a] last:border-0 ${isAi ? 'text-[#ff0088]' : ''}`}>
                    <span className="text-xs text-[#606080]">{displayName}</span>
                    <p className="text-[#c0c0d0]">{a.text}</p>
                  </div>
                )
              })}
            </div>
            <div className={`p-4 border ${roundResult?.correct_guess ? 'border-[#00ff88] bg-[#0a1f0a]' : 'border-[#ff4466] bg-[#1f0a0a]'}`}>
              <p className="text-lg font-bold">{roundResult?.correct_guess ? 'CORRECT!' : 'WRONG!'}</p>
              <p className="text-sm text-[#606080] mt-2">
                {roundResult?.correct_guess
                  ? `+1 point to ${players[askerId]}`
                  : `+1 point to ${players[roundResult?.answers?.find(a => a.player_id !== '__ai__' && a.player_id !== askerId)?.player_id] || 'someone'}`
                }
              </p>
            </div>
            {!winner && (
              <button onClick={nextRound} className="px-8 py-3 bg-[#00ff88] text-[#0a0a0f] font-bold tracking-wider hover:bg-[#00cc6a]">
                NEXT ROUND
              </button>
            )}
            {winner && (
              <div className="text-center py-8">
                <p className="text-3xl font-bold text-[#ffdd00] animate-pulse mb-4">{players[winner]} WINS!</p>
                <button onClick={onLeave} className="px-8 py-3 border border-[#00ff88] text-[#00ff88] hover:bg-[#00ff88] hover:text-[#0a0a0f]">
                  BACK TO LOBBY
                </button>
              </div>
            )}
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
