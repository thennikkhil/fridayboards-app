"use client"
import { Heart, Music, Smile } from "lucide-react"
import { useRouter } from "next/navigation"
import { Icon, Logo } from "./ui-kit"

export function Landing() {
  const router = useRouter()
  return (
    <div className="landing">
      <nav className="topnav">
        <Logo />
        <div className="nav-links">
          <a href="#features">Board tools</a>
          <a href="#students">Group study</a>
        </div>
        <div className="nav-actions">
          <button className="text-btn" onClick={() => router.push("/auth")}>
            Sign in
          </button>
          <button className="ink-btn small" onClick={() => router.push("/dashboard")}>
            Open dashboard <Icon name="arrow" size={16} />
          </button>
        </div>
      </nav>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow">
              <span className="live-dot" /> A whiteboard for study groups
            </div>
            <h1>
              Work it out
              <br />
              <em>together.</em>
            </h1>
            <p>
              Bring a practice question to the board. Sketch your answer, compare notes with a
              classmate, and keep the steps for your next study session.
            </p>
            <div className="hero-actions">
              <button className="coral-btn" onClick={() => router.push("/auth?next=/create")}>
                Create a board <Icon name="arrow" />
              </button>
              <button
                className="watch-btn"
                onClick={() =>
                  document.getElementById("features")?.scrollIntoView({ behavior: "smooth" })
                }
              >
                <span>
                  <Icon name="chevron" size={17} />
                </span>{" "}
                Explore board tools
              </button>
            </div>
          </div>
          <div className="hero-art" aria-label="Example study board about coastal erosion">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="paper board-preview">
              <div className="preview-toolbar">
                <span />
                <span />
                <span />
                <span />
              </div>
              <div className="tape" />
              <div className="yellow-note">
                <b>Coastal erosion</b>
                <br />
                <span>
                  How do waves
                  <br />
                  shape a cliff?
                </span>
                <div className="note-smile">
                  <Smile size="1em" aria-hidden="true" />
                </div>
              </div>
              <div className="mini-card">
                <div className="sunset" />
                <b>Coast at low tide</b>
                <small>Field notes</small>
              </div>
              <div className="scribble">
                waves
                <br />
                <i>wear down rock</i>
              </div>
              <svg className="doodle-arrow" viewBox="0 0 120 70">
                <path d="M4 20c30-20 70-10 92 25M84 37l13 9-4-15" />
              </svg>
            </div>
            <div className="floating-comment">
              I’ll sketch the cliff.{" "}
              <b>
                <Heart size="1em" aria-hidden="true" />
              </b>
            </div>
            <div className="sticker flower">
              <i />
              <i />
              <i />
              <i />
              <b />
            </div>
            <div className="sticker face">•‿•</div>
          </div>
        </section>

        <section className="features" id="features">
          <div className="section-heading">
            <h2>On the study board</h2>
          </div>
          <div className="feature-grid">
            <article className="feature-card lavender">
              <div className="feature-icon">
                <Icon name="spark" />
              </div>
              <h3>Mark up a reading</h3>
              <p>
                Add a PDF, highlight a passage, and jot down the question you want to ask in class.
              </p>
              <div className="feature-art flow-art">
                <span>passage</span>
                <span>question</span>
                <span>notes</span>
                <svg viewBox="0 0 220 95">
                  <path d="M30 60c45-70 80 45 145-20" />
                </svg>
              </div>
            </article>
            <article className="feature-card mint" id="students">
              <div className="feature-icon">
                <Icon name="share" />
              </div>
              <h3>Compare solutions</h3>
              <p>
                Share a board with a classmate. Follow their cursor as they draw, or start a call to
                talk through a tricky step.
              </p>
              <div className="feature-art people-art">
                <i>M</i>
                <i>J</i>
                <i>A</i>
                <div>
                  3 classmates
                  <br />
                  <b>one board</b>
                </div>
              </div>
            </article>
            <article className="feature-card peach">
              <div className="feature-icon">
                <Icon name="music" />
              </div>
              <h3>Replay a lecture</h3>
              <p>
                Add a YouTube video beside your notes. Pause on a diagram and draw your own version.
              </p>
              <div className="feature-art player">
                <div className="album">
                  <Music size="1em" aria-hidden="true" />
                </div>
                <div>
                  <b>Coasts and waves</b>
                  <small>Lecture clip · 2:31</small>
                  <div className="soundbars">
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                  </div>
                </div>
              </div>
            </article>
          </div>
        </section>
      </main>
      <footer className="landing-footer">
        <Logo />
        <button onClick={() => router.push("/auth")}>
          Sign in <Icon name="arrow" size={16} />
        </button>
      </footer>
    </div>
  )
}
