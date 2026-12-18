import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ArrowLeftRight,
  Compass,
  MessagesSquare,
  Clock3,
  UserRound,
  LayoutDashboard,
  LogOut,
  Camera,
  Guitar,
  CodeXml,
  Star,
  Plus,
  Send,
  GraduationCap,
} from "lucide-react";
import "./style.css";
async function api(path, body, method = body ? "POST" : "GET") {
  let response;
  try {
    response = await fetch("/api/" + path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw Error("Could not connect. Check your connection and try again.");
  }
  const data = await response.json().catch(() => null);
  if (!data)
    throw Error(
      "The server returned an unexpected response. Please try again.",
    );
  if (!response.ok) {
    if (response.status === 401 && path !== "login")
      window.dispatchEvent(new Event("expired"));
    throw Error(data.error || "Something went wrong. Please try again.");
  }
  return data;
}
function useData(path, poll = 0) {
  const [state, set] = useState({});
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true,
      busy = false;
    async function refresh() {
      if (busy) return;
      busy = true;
      try {
        const data = await api(path);
        if (active) set({ path, data });
      } catch (e) {
        if (active) set({ path, error: e.message });
      } finally {
        busy = false;
      }
    }
    refresh();
    const timer = poll && setInterval(refresh, poll);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [path, poll, attempt]);
  if (state.path !== path) return [null, <p role="status">Loading…</p>];
  return [
    state.data,
    state.error && (
      <div className="feedback" role="alert">
        <p>{state.error}</p>
        <button
          type="button"
          className="soft"
          onClick={() => retry((n) => n + 1)}
        >
          Try again
        </button>
      </div>
    ),
    () => retry((n) => n + 1),
  ];
}

function useFormFeedback() {
  const [error, setError] = useState("");
  function invalid(form, field, message) {
    setError(message);
    form.elements.namedItem(field)?.focus();
  }
  return { error, invalid, clear: () => setError("") };
}
function FormError({ message }) {
  return message ? (
    <p className="field-error" role="alert">
      {message}
    </p>
  ) : null;
}
function Logo() {
  return (
    <a className="logo" href="#">
      <ArrowLeftRight />
      SkillSwap
    </a>
  );
}
const links = [
  ["Dashboard", LayoutDashboard],
  ["Discover", Compass],
  ["Messages", MessagesSquare],
  ["Exchanges", Clock3],
  ["Profile", UserRound],
];
function App() {
  const mainRef = useRef(null);
  const [route, go] = useState(location.hash),
    [user, set] = useState(),
    [notice, show] = useState(""),
    [busy, wait] = useState(false);
  const [page, arg] = route.slice(1).split("/");
  useEffect(() => {
    const change = () => {
      const target = location.hash;
      go(target);
      show("");
      window.scrollTo(0, 0);
      requestAnimationFrame(() =>
        mainRef.current?.focus({ preventScroll: true }),
      );
    };
    const expired = () => set(null);
    window.addEventListener("hashchange", change);
    window.addEventListener("expired", expired);
    api("me")
      .then(set)
      .catch((e) => {
        set(null);
        if (e.message !== "Sign in to continue") show(e.message);
      });
  }, []);
  // Refresh account snapshots independently from lesson lists, even on open forms.
  useEffect(() => {
    if (!user || busy) return;
    let active = true,
      running = false;
    async function refresh() {
      if (running) return;
      running = true;
      try {
        const latest = await api("me");
        if (active) set(latest);
      } catch (e) {
        if (active) show(e.message);
      } finally {
        running = false;
      }
    }
    refresh();
    const timer = setInterval(refresh, 2500);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [route, user?.id, busy]);
  async function act(fn, message) {
    if (busy) return;
    wait(true);
    show("");
    try {
      await fn();
      show(message || "");
    } catch (e) {
      show(e.message || "Please try again");
    } finally {
      wait(false);
    }
  }
  const props = {
    user,
    set,
    act,
    busy,
    arg,
    reload: async () => set(await api("me")),
  };
  if (user === undefined) return <main role="status">Loading…</main>;

  const Page =
    { Discover, Messages, Exchanges, Profile, Member }[page] || Dashboard;
  return (
    <div className={!user ? "public" : ""}>
      <a
        className="skip-link"
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          mainRef.current?.focus();
        }}
      >
        Skip to main content
      </a>
      <header>
        <div className="bar">
          <Logo />
          {user ? (
            <>
              <nav aria-label="Main navigation">
                {links.map(([label, Icon]) => (
                  <a
                    key={label}
                    href={"#" + label}
                    aria-current={
                      (page || "Dashboard") === label ? "page" : undefined
                    }
                    className={(page || "Dashboard") === label ? "active" : ""}
                  >
                    <Icon />
                    {label}
                  </a>
                ))}
              </nav>
              <button
                className="plain"
                aria-label="Log out"
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    await api("logout", {});
                    set(null);
                    location.hash = "";
                  })
                }
              >
                <LogOut />
              </button>
            </>
          ) : (
            <div className="row">
              <a href="#login">Log in</a>
              <a className="btn" href="#register">
                Get started <ArrowRight />
              </a>
            </div>
          )}
        </div>
      </header>
      {notice && (
        <div role="status">
          <button className="toast" onClick={() => show("")}>
            {notice} ×
          </button>
        </div>
      )}
      <main id="main-content" ref={mainRef} tabIndex={-1}>
        {user ? (
          <Page key={user.id + route} {...props} />
        ) : page === "register" || page ? (
          <Auth key={page} register={page === "register"} {...props} />
        ) : (
          <Landing />
        )}
      </main>
    </div>
  );
}
function Landing() {
  return (
    <>
      <section className="hero">
        <div>
          <small>PEER-TO-PEER LEARNING</small>
          <h1>
            Share a skill.
            <br />
            <em>Learn a skill.</em>
          </h1>
          <p>
            Teach what you know and learn what you love. Trade time with other
            learners, without spending money.
          </p>
          <a className="btn" href="#register">
            Join SkillSwap <ArrowRight />
          </a>
        </div>
        <div className="art" aria-hidden="true">
          <div className="orbit">
            <ArrowLeftRight className="swap" />
            <b>
              <Camera /> Photography
            </b>
            <b>
              <Guitar /> Guitar
            </b>
            <b>
              <CodeXml /> Coding
            </b>
          </div>
        </div>
      </section>
      <div className="cards">
        {[
          [
            UserRound,
            "List your skills",
            "Add what you can teach and what you want to learn.",
          ],
          [Compass, "Find a match", "Meet people with complementary skills."],
          [
            Clock3,
            "Exchange time",
            "Start with 2 credits. One hour costs one credit.",
          ],
        ].map(([Icon, title, body]) => (
          <article key={title}>
            <Icon />
            <h3>{title}</h3>
            <p>{body}</p>
          </article>
        ))}
      </div>
    </>
  );
}
function Auth({ register, act, set, busy }) {
  const feedback = useFormFeedback();
  return (
    <form
      className="panel auth"
      onChange={feedback.clear}
      onSubmit={(e) => {
        e.preventDefault();
        if (register && !e.target.elements.name.value.trim()) {
          feedback.invalid(e.target, "name", "Enter your full name.");
          return;
        }
        const body = Object.fromEntries(new FormData(e.target));
        act(async () => {
          set(await api(register ? "register" : "login", body));
          location.hash = register ? "Profile" : "Dashboard";
        });
      }}
    >
      <h2>{register ? "Create your account" : "Welcome back"}</h2>
      {register && (
        <label>
          Full name
          <input name="name" autoComplete="name" required maxLength="60" />
        </label>
      )}
      <label>
        Email
        <input type="email" name="email" autoComplete="email" required />
      </label>
      <label>
        Password
        <input
          type="password"
          name="password"
          autoComplete={register ? "new-password" : "current-password"}
          placeholder="At least 8 characters"
          required
          minLength="8"
          maxLength="128"
        />
      </label>
      <FormError message={feedback.error} />
      <button disabled={busy}>
        {register ? "Register" : "Log in"} <ArrowRight />
      </button>
      <a href={register ? "#login" : "#register"}>
        {register ? "Already a member? Log in" : "New here? Create an account"}
      </a>
    </form>
  );
}
function Skills({ person }) {
  return ["teach", "learn"].map((kind) => (
    <div key={kind}>
      <small>{kind === "teach" ? "TEACHING" : "LEARNING"}</small>
      <div className="row wrap">
        {person[kind].map((s) => (
          <span className={"tag " + kind} key={s.name}>
            {s.name}
          </span>
        ))}
        {!person[kind].length && <p>None listed</p>}
      </div>
    </div>
  ));
}
function Dashboard({ user }) {
  return (
    <>
      <section className="banner">
        <div>
          <small>YOUR DASHBOARD</small>
          <h2>Hello, {user.name.split(" ")[0]}!</h2>
          <p>What would you like to learn today?</p>
          <a className="btn" href="#Discover">
            Discover skills <ArrowRight />
          </a>
        </div>
        <article>
          <Clock3 />
          <h2>{(user.units - user.held) / 2} credits</h2>Available ·{" "}
          {user.held / 2} reserved
        </article>
      </section>
      <div className="cards">
        <article>
          <h3>My skills</h3>
          <Skills person={user} />
          <a href="#Profile">Edit profile →</a>
        </article>
        <article>
          <MessagesSquare />
          <h3>Messages</h3>
          <p>Plan a session with your learning partner.</p>
          <a href="#Messages">Open inbox →</a>
        </article>
        <article>
          <GraduationCap />
          <h3>Exchanges</h3>
          <p>Manage requests and confirm completed lessons.</p>
          <a href="#Exchanges">View lessons →</a>
        </article>
      </div>
      <h2>Suggested partners</h2>
      <People path="users" />
    </>
  );
}
function Profile({ user, set, act, busy }) {
  const [draft, edit] = useState(user);
  const [dirty, markDirty] = useState(false);
  const [formError, setFormError] = useState("");
  const formRef = useRef(null);
  const conflict = dirty && user.revision !== draft.revision;
  useEffect(() => {
    if (!dirty) edit(user);
  }, [user, dirty]);
  function update(key, value) {
    setFormError("");
    markDirty(true);
    edit({ ...draft, [key]: value });
  }
  return (
    <>
      <h2>My profile</h2>
      <form
        className="panel"
        ref={formRef}
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.name.trim()) {
            setFormError("Enter your full name.");
            formRef.current.elements.name.focus();
            return;
          }
          for (const kind of ["teach", "learn"]) {
            const seen = new Set();
            for (const [index, skill] of draft[kind].entries()) {
              const name = skill.name
                .trim()
                .replace(/\s+/g, " ")
                .toLocaleLowerCase();
              if (!name || seen.has(name)) {
                setFormError(
                  !name
                    ? "Enter a skill name."
                    : "List each skill only once per section.",
                );
                formRef.current
                  .querySelectorAll('[data-skill="' + kind + '"]')
                  [index]?.focus();
                return;
              }
              seen.add(name);
            }
          }
          setFormError("");
          act(async () => {
            const { id, name, bio, teach, learn, revision } = draft;
            const saved = await api(
              "me",
              { id, name, bio, teach, learn, revision },
              "PUT",
            );
            markDirty(false);
            edit(saved);
            set(saved);
          }, "Profile saved");
        }}
      >
        <label>
          Full name
          <input
            name="name"
            required
            maxLength="60"
            value={draft.name}
            onChange={(e) => update("name", e.target.value)}
          />
        </label>
        <label>
          About me
          <textarea
            maxLength="600"
            value={draft.bio}
            onChange={(e) => update("bio", e.target.value)}
          />
        </label>
        {["teach", "learn"].map((k) => (
          <section key={k}>
            <h3>Skills I {k === "teach" ? "teach" : "want to learn"}</h3>
            {draft[k].map((skill, i) => {
              function change(key, value) {
                update(
                  k,
                  draft[k].map((s, j) =>
                    i === j ? { ...s, [key]: value } : s,
                  ),
                );
              }
              return (
                <div className="row" key={i}>
                  <input
                    required
                    data-skill={k}
                    aria-label={k + " skill"}
                    placeholder="Skill"
                    maxLength="40"
                    value={skill.name}
                    onChange={(e) => change("name", e.target.value)}
                  />
                  <select
                    aria-label={k + " category"}
                    value={skill.category}
                    onChange={(e) => change("category", e.target.value)}
                  >
                    {user.categories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="plain"
                    aria-label={
                      "Remove " + k + " skill " + (skill.name || i + 1)
                    }
                    onClick={() =>
                      update(
                        k,
                        draft[k].filter((_, j) => j !== i),
                      )
                    }
                  >
                    ×
                  </button>
                </div>
              );
            })}
            <button
              type="button"
              className="soft"
              disabled={draft[k].length >= 12}
              onClick={() =>
                update(k, [
                  ...draft[k],
                  { name: "", category: user.categories[0] },
                ])
              }
            >
              <Plus /> Add {k === "teach" ? "teaching" : "learning"} skill
            </button>
          </section>
        ))}
        {conflict && (
          <div role="alert">
            Your profile changed elsewhere. Copy any edits you want to keep
            before reloading.{" "}
            <button
              type="button"
              className="soft"
              onClick={() => {
                edit(user);
                markDirty(false);
              }}
            >
              Discard draft and reload
            </button>
          </div>
        )}
        <FormError message={formError} />
        <button disabled={busy || conflict}>Save profile</button>
      </form>
      <Reviews person={user} />
    </>
  );
}
function Discover({ user }) {
  const [q, search] = useState(""),
    [category, filter] = useState(""),
    [query, setQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQuery(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);
  return (
    <>
      <h2>Discover partners</h2>
      <div className="row filters">
        <input
          type="search"
          aria-label="Search by skill or name"
          placeholder="Search by skill or name"
          maxLength="60"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Teaching category"
          value={category}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All teaching categories</option>
          {user.categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        {(q || category) && (
          <button
            className="soft"
            type="button"
            onClick={() => {
              search("");
              setQuery("");
              filter("");
            }}
          >
            Clear filters
          </button>
        )}
      </div>
      <People path={"users?" + new URLSearchParams({ q: query, category })} />
    </>
  );
}
function People({ path }) {
  const [people, state] = useData(path);
  if (state) return state;
  if (!people.length)
    return (
      <div className="feedback">
        <p>No partners found. Try another skill or category.</p>
        {path === "users" && <a href="#Discover">Explore partners →</a>}
      </div>
    );
  return (
    <div className="cards">
      {people.slice(0, path === "users" ? 3 : undefined).map((p) => (
        <article key={p.id}>
          <div className="row wrap">
            <h3>{p.name}</h3>
            <span className="tag">{p.match}% match</span>
          </div>
          <p>
            {p.matchDetails.matched} of {p.matchDetails.requested} listed learning
            goals match.
            {p.matchDetails.youCanLearn.skills.length > 0 && (
              <> You can learn: {p.matchDetails.youCanLearn.skills.join(", ")}.</>
            )}
            {p.matchDetails.theyCanLearn.skills.length > 0 && (
              <> They can learn from you: {p.matchDetails.theyCanLearn.skills.join(", ")}.</>
            )}
            {p.matchDetails.requested === 0 && " No learning goals listed."}
          </p>
          <p>{p.bio}</p>
          <Skills person={p} />
          <a href={"#Member/" + p.id}>View profile →</a>
        </article>
      ))}
    </div>
  );
}
function Member(props) {
  const [person, state] = useData("users/" + props.arg);
  if (state) return state;
  return (
    <div className="split">
      <article>
        <h2>{person.name}</h2>
        <p>{person.bio}</p>
        <Skills person={person} />
        <a className="btn" href={"#Messages/" + person.id}>
          Message
        </a>
      </article>
      <div>
        <Request {...props} person={person} />
        <Reviews person={person} />
      </div>
    </div>
  );
}
function Messages({ arg, ...props }) {
  const [threads, state] = useData("threads", 2500);
  return (
    <>
      <h2>Messages</h2>
      <div className="split">
        <article>
          {state ||
            threads.map((t) => (
              <a
                className={String(t.id) === arg ? "tag" : ""}
                href={"#Messages/" + t.id}
                key={t.id}
              >
                {t.name}
              </a>
            ))}
          {threads && !threads.length && (
            <p>
              No conversations yet. <a href="#Discover">Find a partner →</a>
            </p>
          )}
        </article>
        {arg ? (
          <Chat peer={arg} {...props} />
        ) : (
          <p>Select a conversation or message someone from their profile.</p>
        )}
      </div>
    </>
  );
}
function Chat({ peer, user, act, busy }) {
  const [body, type] = useState("");
  const [thread, state, refresh] = useData("messages/" + peer, 2000);
  const box = React.useRef();
  const follow = useRef(true);
  const feedback = useFormFeedback();
  useEffect(() => {
    if (box.current && follow.current)
      box.current.scrollTop = box.current.scrollHeight;
  }, [thread?.items.length]);
  if (state) return state;
  return (
    <article>
      <a href={"#Member/" + peer}>{thread.name} · View profile →</a>
      <div
        ref={box}
        role="log"
        aria-label="Conversation"
        className="chat"
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 48;
        }}
      >
        {!thread.items.length && <p>Start your conversation here.</p>}
        {thread.items.map((m) => (
          <div
            className={"bubble " + (m.sender === user.id ? "mine" : "")}
            key={m.id}
          >
            {m.body}
            <div className="text-xs opacity-80">
              {new Date(m.created).toLocaleString()}
            </div>
          </div>
        ))}
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!body.trim()) {
            feedback.invalid(
              e.target,
              "body",
              "Write a message before sending.",
            );
            return;
          }
          act(async () => {
            await api("messages/" + peer, { body: body.trim() });
            type("");
            feedback.clear();
            follow.current = true;
            refresh();
          }, "Message sent");
        }}
      >
        <input
          name="body"
          required
          maxLength="1500"
          disabled={busy}
          aria-label="Write a message"
          placeholder="Write a message"
          value={body}
          onChange={(e) => {
            type(e.target.value);
            feedback.clear();
          }}
        />
        <button aria-label="Send" disabled={busy}>
          <Send />
        </button>
      </form>
      <FormError message={feedback.error} />
    </article>
  );
}
function Request({ person, user, act, busy, reload }) {
  const feedback = useFormFeedback();
  const available = (user.units - user.held) / 2;
  if (!person.teach.length) return <p>No teaching skills listed.</p>;
  return (
    <form
      className="panel"
      onChange={feedback.clear}
      onSubmit={(e) => {
        e.preventDefault();
        const fields = Object.fromEntries(new FormData(e.target));
        if (
          !Number.isFinite(Date.parse(fields.starts)) ||
          Date.parse(fields.starts) <= Date.now()
        ) {
          feedback.invalid(
            e.target,
            "starts",
            "Choose a future date and time.",
          );
          return;
        }
        if (Number(fields.units) / 2 > available) {
          feedback.invalid(
            e.target,
            "units",
            "Choose a duration within your available credits.",
          );
          return;
        }
        act(async () => {
          await api("lessons", {
            teacher: person.id,
            skill: fields.skill,
            starts: Date.parse(fields.starts),
            units: Number(fields.units),
          });
          await reload();
          location.hash = "Exchanges";
        });
      }}
    >
      <h3>Request a lesson</h3>
      <label>
        Skill
        <select name="skill">
          {person.teach.map((s) => (
            <option key={s.name}>{s.name}</option>
          ))}
        </select>
      </label>
      <label>
        Local date and time
        <input name="starts" type="datetime-local" required />
      </label>
      <label>
        Duration
        <select name="units">
          {Array.from({ length: 8 }, (_, i) => (
            <option value={i + 1} key={i}>
              {(i + 1) / 2} h · {(i + 1) / 2} credits
            </option>
          ))}
        </select>
      </label>
      <p aria-live="polite">
        {available} credits available. Requests reserve credits until closed.
      </p>
      <FormError message={feedback.error} />
      <button disabled={busy || available < 0.5}>Send request</button>
      {available < 0.5 && (
        <p>There are no credits available for a new request.</p>
      )}
    </form>
  );
}
function Exchanges(props) {
  const [lessons, state, refresh] = useData("lessons", 4000);
  const { user, act, busy, reload } = props;
  return (
    <>
      <h2>Exchanges</h2>
      {state ||
        (!lessons.length ? (
          <p>
            No lessons yet. <a href="#Discover">Discover partners →</a>
          </p>
        ) : (
          <div className="cards">
            {lessons.map((l) => {
              const teaching = l.teacher === user.id,
                pending = l.status === "pending",
                accepted = l.status === "accepted";
              const confirmed = teaching ? l.teacherDone : l.learnerDone;
              function perform(action, body = {}) {
                act(
                  async () => {
                    await api("lessons/" + l.id + "/" + action, body);
                    await reload();
                    refresh();
                  },
                  action === "review" ? "Review posted" : "Lesson updated",
                );
              }
              function button(action) {
                return (
                  <button
                    className="capitalize"
                    disabled={busy}
                    onClick={() => perform(action)}
                  >
                    {action}
                  </button>
                );
              }
              return (
                <article key={l.id}>
                  <small>
                    {teaching ? "TEACHING" : "LEARNING"} ·{" "}
                    {l.status.toUpperCase()}
                  </small>
                  <h3>
                    {l.skill} with {l.name}
                  </h3>
                  <p>
                    {new Date(l.starts).toLocaleString()}
                    <br />
                    {l.units / 2} h · {l.units / 2} credits
                  </p>
                  <a href={"#Messages/" + (teaching ? l.learner : l.teacher)}>
                    Message →
                  </a>
                  {pending && (
                    <p>Unanswered requests expire at the start time.</p>
                  )}
                  {accepted && (
                    <p>
                      Completion opens {new Date(l.ends).toLocaleString()}. Both
                      must confirm by {new Date(l.deadline).toLocaleString()} or
                      the reservation is released without payment.
                    </p>
                  )}
                  {accepted && l.canComplete && (
                    <p>
                      {confirmed
                        ? "Waiting for partner confirmation"
                        : l.teacherDone || l.learnerDone
                          ? "Your partner confirmed completion."
                          : "Confirm after the lesson."}
                    </p>
                  )}
                  <div className="row wrap">
                    {pending && teaching && (
                      <>
                        {button("accept")}
                        {button("reject")}
                      </>
                    )}
                    {((pending && !teaching) ||
                      (accepted && !l.teacherDone && !l.learnerDone)) &&
                      button("cancel")}
                    {accepted &&
                      l.canComplete &&
                      !confirmed &&
                      button("complete")}
                  </div>
                  {l.status === "completed" &&
                    (l.stars ? (
                      <p>Reviewed · {l.stars}/5</p>
                    ) : (
                      <Review perform={perform} busy={busy} />
                    ))}
                </article>
              );
            })}
          </div>
        ))}
    </>
  );
}
function Review({ perform, busy }) {
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        perform("review", {
          stars: Number(f.get("stars")),
          feedback: f.get("feedback"),
        });
      }}
    >
      <label>
        Rating
        <select name="stars" required>
          <option value="">Select stars</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n} ★
            </option>
          ))}
        </select>
      </label>
      <textarea
        name="feedback"
        required
        maxLength="600"
        aria-label="Share feedback"
        placeholder="Share feedback"
      />
      <button disabled={busy}>Post review</button>
    </form>
  );
}
function Reviews({ person }) {
  return (
    <article>
      <h3>Reviews</h3>
      {person.reviews.length ? (
        person.reviews.map((r, i) => (
          <div key={i}>
            <b className="row">
              <Star />
              {r.stars}/5 · {r.name}
            </b>
            <p>{r.feedback}</p>
          </div>
        ))
      ) : (
        <p>No reviews yet.</p>
      )}
    </article>
  );
}
createRoot(document.getElementById("root")).render(<App />);
