import gsap from 'gsap';
import { useEffect, useRef, useState } from 'react';
import { Goo } from './components/Goo';
import { AEO_EXAMPLES, SOLUTIONS, WORKFLOW_STEPS } from './content/krama';
import { Stage } from './engine/stage';
import { THEMES } from './engine/themes';
import { jellySkin } from './lib/skin';
import { placeStage } from './scroll/place';
import { smoothWheel } from './scroll/smoothWheel';

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const [scene, setScene] = useState('hero');
  const [workflowStep, setWorkflowStep] = useState(0);
  const [activeSolution, setActiveSolution] = useState(0);
  const [activeAeo, setActiveAeo] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let near = 'hero';
    let since = performance.now();
    let placing = false;

    const stage = new Stage(canvas, {
      frame: () => {
        if (!placing) return;
        const next = placeStage(stage);
        setWorkflowStep(next.workflowStep);
        const now = performance.now();
        if (next.scene !== near) {
          near = next.scene;
          since = now;
        } else if (now - since > 110) {
          setScene(near);
        }
      },
    });
    stageRef.current = stage;

    // Opening arrival choreography (like jellico): center drop-in, then reveal page
    stage.core.x.to = 0;
    stage.core.y.to = 0;
    stage.core.radius.to = 1.15;
    gsap.delayedCall(0.18, () => stage.poke());
    const arriveTimer = gsap.delayedCall(0.95, () => {
      placing = true;
      setOpen(true);
      gsap.from('.hero-copy > *', {
        y: 28,
        opacity: 0,
        duration: 0.75,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
      gsap.from('.nav-wrap', {
        y: -24,
        opacity: 0,
        duration: 0.65,
        ease: 'back.out(1.4)',
        clearProps: 'transform,opacity',
      });
    });

    const offWheel = smoothWheel();
    let lastY = scrollY;
    const onScroll = () => {
      const dy = gsap.utils.clamp(-120, 120, scrollY - lastY);
      lastY = scrollY;
      stage.drag(dy);
      jellySkin.sag(-dy * 0.75);
    };
    addEventListener('scroll', onScroll, { passive: true });

    return () => {
      arriveTimer.kill();
      offWheel();
      removeEventListener('scroll', onScroll);
      stage.destroy();
      stageRef.current = null;
    };
  }, []);

  useEffect(() => {
    const palette = THEMES[scene] ?? THEMES.hero;
    const root = document.documentElement.style;
    root.setProperty('--bg', palette.bg);
    root.setProperty('--ink', palette.ink);
    root.setProperty('--muted', palette.muted);
    root.setProperty('--accent', palette.accent);
    root.setProperty('--accent-text', palette.accentText);
    stageRef.current?.setTheme(scene);
  }, [scene]);

  return (
    <>
      <canvas ref={canvasRef} className="stage-canvas" aria-hidden="true" />

      <header className="nav-wrap" style={{ visibility: open ? 'visible' : 'hidden' }}>
        <nav className="nav" aria-label="Primary">
          <Goo />
          <a href="#hero" className="brand">
            krama
          </a>
          <div className="nav-links">
            <a href="#workflow">Workflows</a>
            <a href="#solutions">Solutions</a>
            <a href="#aeo">AEO India</a>
            <a href="#contact" className="nav-cta">
              Book a Call
            </a>
          </div>
        </nav>
      </header>

      <main className="page" style={{ visibility: open ? 'visible' : 'hidden' }}>
        {/* 1. HERO */}
        <section id="hero" className="section hero" data-stop="hero">
          <div className="hero-grid">
            <div className="hero-copy">
              <span className="eyebrow">Tech · Workflow Consultancy · AEO India</span>
              <h1>
                Systems that scale.
                <br />
                Visibility that answers.
              </h1>
              <p className="lead">
                We help startups, SMBs, and enterprises replace operational chaos with custom
                software, clean workflows, and #1 citations across AI answer engines.
              </p>
              <div className="actions">
                <a href="#contact" className="btn primary">
                  <Goo dark />
                  Start Your System
                </a>
                <a href="#aeo" className="btn ghost">
                  <Goo />
                  Explore AEO India
                </a>
              </div>
            </div>
            <div className="spot-wrap">
              <i className="spot" aria-hidden="true" />
              <span className="hint">Grab &amp; pull the core</span>
            </div>
          </div>
        </section>

        {/* 2. WORKFLOW CONSULTANCY (STICKY) */}
        <section id="workflow" className="workflow" data-stop="workflow">
          <div className="sticky-hold">
            <div className="workflow-copy">
              <span className="eyebrow">Business Consultancy</span>
              <h2>Before code, we fix how your business moves.</h2>
              <ol className="step-list">
                {WORKFLOW_STEPS.map((s, i) => (
                  <li key={s.title} className={i === workflowStep ? 'step active' : 'step'}>
                    <h3>{s.title}</h3>
                    <div>
                      <p>{s.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="spot-wrap">
              <i className="spot" aria-hidden="true" />
            </div>
          </div>
        </section>

        {/* 3. SOLUTIONS */}
        <section id="solutions" className="section solutions" data-stop="solutions">
          <div className="solutions-grid">
            <div className="spot-wrap">
              <i className="spot" aria-hidden="true" />
            </div>
            <div className="solutions-panel">
              <span className="eyebrow">Built for Every Stage</span>
              <h2>Software &amp; systems tailored to your growth.</h2>
              <div className="pill-row" role="tablist">
                {SOLUTIONS.map((item, i) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={i === activeSolution}
                    className={i === activeSolution ? 'pill active' : 'pill'}
                    onClick={() => {
                      setActiveSolution(i);
                      stageRef.current?.setReelIndex(i);
                    }}
                  >
                    <Goo dark={i === activeSolution} />
                    {item.tag}
                  </button>
                ))}
              </div>
              <article className="editorial-panel">
                <span className="card-meta">{SOLUTIONS[activeSolution].clients}</span>
                <h3>{SOLUTIONS[activeSolution].title}</h3>
                <p>{SOLUTIONS[activeSolution].desc}</p>
              </article>
            </div>
          </div>
        </section>

        {/* 4. AEO INDIA */}
        <section id="aeo" className="section aeo" data-stop="aeo">
          <div className="aeo-grid">
            <div className="aeo-copy">
              <span className="eyebrow">Answer Engine Optimization · India</span>
              <h2>Don’t just rank on links. Be the answer AI gives.</h2>
              <p className="lead">
                Buyers across India now ask ChatGPT, Perplexity, and Google AI Overviews before
                visiting websites. We structure your brand, schemas, and authority so AI cites you
                first.
              </p>
              <div className="pill-row">
                {AEO_EXAMPLES.map((ex, i) => (
                  <button
                    key={ex.query}
                    type="button"
                    className={i === activeAeo ? 'pill active' : 'pill'}
                    onClick={() => {
                      setActiveAeo(i);
                      stageRef.current?.poke();
                    }}
                  >
                    <Goo dark={i === activeAeo} />
                    Query #{i + 1}
                  </button>
                ))}
              </div>
              <div className="editorial-panel">
                <div className="aeo-query">“{AEO_EXAMPLES[activeAeo].query}”</div>
                <p className="aeo-answer">{AEO_EXAMPLES[activeAeo].answer}</p>
                <span className="aeo-badge">{AEO_EXAMPLES[activeAeo].citation}</span>
              </div>
            </div>
            <div className="spot-wrap">
              <i className="spot" aria-hidden="true" />
            </div>
          </div>
        </section>

        {/* 5. PROCESS */}
        <section id="process" className="section process" data-stop="process">
          <div className="process-inner">
            <span className="eyebrow">How We Partner</span>
            <h2>One team from strategy to deployment.</h2>
            <div className="spot-wrap small-spot">
              <i className="spot" aria-hidden="true" />
            </div>
            <div className="cards-3">
              <article className="editorial-panel">
                <h3>Discovery &amp; Ops Audit</h3>
                <p>We shadow your current workflow and pinpoint high-ROI automation &amp; AEO wins.</p>
              </article>
              <article className="editorial-panel">
                <h3>Architecture &amp; Build</h3>
                <p>Weekly shippable milestones—clean code, clear documentation, zero black boxes.</p>
              </article>
              <article className="editorial-panel">
                <h3>Scale &amp; AI Visibility</h3>
                <p>Ongoing workflow tuning and AEO monitoring as your market and team grow.</p>
              </article>
            </div>
          </div>
        </section>

        {/* 6. CONTACT / CTA */}
        <section id="contact" className="section contact" data-stop="contact">
          <div className="contact-grid">
            <div className="contact-copy">
              <span className="eyebrow">Let’s Build</span>
              <h2>Ready to streamline your workflows &amp; own AI search?</h2>
              <p className="lead">
                Whether you’re an early-stage startup, a growing Indian SMB, or an enterprise team,
                let’s map your system in a 30-minute call.
              </p>
              <div className="actions">
                <a href="mailto:hello@krama.in" className="btn primary">
                  <Goo dark />
                  hello@krama.in
                </a>
                <a href="#hero" className="btn ghost">
                  <Goo />
                  Back to Top
                </a>
              </div>
            </div>
            <div className="spot-wrap">
              <i className="spot" aria-hidden="true" />
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
