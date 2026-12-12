type RotationProps = { onLeave: () => void }

export const RotationPrompt = ({ onLeave }: RotationProps) => (
  <section className="rotation-prompt" aria-labelledby="rotation-title">
    <svg viewBox="0 0 96 96" width="96" height="96" fill="none" stroke="currentColor"
      strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="12" y="40" width="72" height="40" rx="7" />
      <path d="M74 56v8M24 29a28 28 0 0 1 51-3m-14-4 15 5 4-15" />
    </svg>
    <h2 id="rotation-title">Поверните устройство</h2>
    <p>Для игры держите экран горизонтально.</p>
    <button onClick={onLeave}>На сайт</button>
  </section>
)
