import { useState, useRef, useEffect } from "react";
import { askQuestion } from "./api.js";
import "./ChatPanel.css";

export default function ChatPanel({ currentZoneId, route }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, sending]);

  async function handleSend() {
    const text = input.trim();
    if (!text || sending) return;

    setInput("");
    setMessages((prev) => [...prev, { role: "fan", text }]);
    setSending(true);

    try {
      const answer = await askQuestion(currentZoneId, text, route);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          detectedLanguage: answer.detected_language,
          replyOriginal: answer.reply_original,
          replyGloss: answer.reply_english_gloss,
          mock: answer.mock,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [...prev, { role: "error", text: err.message }]);
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  return (
    <div className={`chat-panel ${open ? "chat-open" : "chat-closed"}`}>
      <button className="chat-toggle" onClick={() => setOpen((v) => !v)}>
        <span>Ask a question · any language</span>
        <span className="chat-toggle-icon">{open ? "–" : "+"}</span>
      </button>

      {open && (
        <div className="chat-body">
          <div className="chat-messages" ref={listRef}>
            {messages.length === 0 && (
              <p className="chat-empty">Ask about restrooms, food, medical points, or how much farther to your gate — in any language.</p>
            )}
            {messages.map((m, i) => {
              if (m.role === "fan") {
                return (
                  <div key={i} className="chat-bubble chat-bubble-fan">
                    {m.text}
                  </div>
                );
              }
              if (m.role === "error") {
                return (
                  <div key={i} className="chat-bubble chat-bubble-error">
                    Couldn't get an answer: {m.text}
                  </div>
                );
              }
              return (
                <div key={i} className="chat-bubble chat-bubble-assistant">
                  {m.mock && <span className="chat-mock-tag">MOCK MODE</span>}
                  <span className="chat-language-tag">{m.detectedLanguage}</span>
                  <p className="chat-reply-original">{m.replyOriginal}</p>
                  <p className="chat-reply-gloss">{m.replyGloss}</p>
                </div>
              );
            })}
            {sending && <div className="chat-bubble chat-bubble-assistant chat-thinking">Thinking…</div>}
          </div>

          <div className="chat-input-row">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type in any language…"
              rows={1}
            />
            <button onClick={handleSend} disabled={sending || !input.trim()}>
              Send
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
