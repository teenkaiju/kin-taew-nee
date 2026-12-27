import { useCallback, useEffect, useRef, useState } from "react";
import { api, upload } from "@/lib/api.ts";
import { compressImage } from "@/lib/image.ts";
import { Link, navigate } from "@/app/router.tsx";
import { ErrorBox, LoadError } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { dayTime } from "@/components/SupportThread.tsx";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { SITE_ORIGINS } from "@shared/sites.ts";
import { POST_BLOCKS_MAX, POST_CATEGORIES, POST_EXCERPT_MAX, POST_TITLE_MAX, type PostBlock, type PostCategory, type PostInput } from "@shared/site-posts.ts";
import { ask } from "../components/Ask.tsx";
import { Icon } from "../components/AdminLayout.tsx";

type Post = Omit<PostInput, "pinned"> & { id: string; status: "draft" | "published"; publish_at: number | null; pinned: number; updated_at: number };
type Block = PostBlock & { id: number };
type Draft = Omit<PostInput, "blocks"> & { blocks: Block[] };
const NAME: Record<PostBlock["t"], string> = { h: "หัวข้อ", p: "ข้อความ", img: "รูป", quote: "คำพูด", btn: "ปุ่ม" };
const imgSrc = (key: string) => `/api/img/${key}`;
let seq = 1;

/** เขียนโพสต์ของเว็บกลาง: พิมพ์บนกระดาษที่หน้าตาเหมือนหน้าเว็บจริง · ร่างบันทึกเอง โพสต์ที่อยู่บนเว็บต้องกดบันทึก */
export default function PostEditorPage({ id }: { id: string }) {
  const [post, setPost] = useState<Post | null>(null);
  const [d, setD] = useState<Draft | null>(null);
  const [on, setOn] = useState(0);
  const [narrow, setNarrow] = useState(false);
  const [when, setWhen] = useState("");
  const [state, setState] = useState<"saved" | "dirty" | "saving">("saved");
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const base = useRef(0);
  const latest = useRef<Draft | null>(null);
  const saving = useRef<Promise<boolean> | null>(null);

  const load = useCallback(() => {
    setLoadError(null);
    api<{ post: Post }>(`/admin/posts/${id}`)
      .then(({ post: p }) => {
        base.current = p.updated_at;
        const { title, slug, excerpt, category, cover_key, cover_big, cover_small, pinned, blocks } = p;
        const next = { title, slug, excerpt, category, cover_key, cover_big, cover_small, pinned: !!pinned, blocks: blocks.map((b) => ({ ...b, id: seq++ })) };
        latest.current = next;
        setD(next);
        setPost(p);
      })
      .catch((e) => setLoadError(e.message));
  }, [id]);
  useEffect(load, [load]);

  const change = (patch: Partial<Draft>) => {
    latest.current = { ...latest.current!, ...patch };
    setD(latest.current);
    setState("dirty");
  };

  /** บันทึกทีละครั้ง: ถ้ากำลังบันทึกอยู่ให้รอจบก่อน แล้วค่อยส่งของล่าสุด */
  const save = useCallback(async (): Promise<boolean> => {
    if (saving.current) await saving.current;
    const sent = latest.current;
    if (!sent) return false;
    setState("saving");
    const run = (async () => {
      try {
        const r = await api<{ updated_at: number }>(`/admin/posts/${id}`, {
          method: "PUT",
          json: { ...sent, blocks: sent.blocks.map(({ id: _, ...b }) => b), base: base.current },
        });
        base.current = r.updated_at;
        setError(null);
        setState(latest.current === sent ? "saved" : "dirty");
        return true;
      } catch (e: any) {
        setError(e.message);
        setState("dirty");
        return false;
      }
    })();
    saving.current = run;
    const ok = await run;
    saving.current = null;
    return ok;
  }, [id]);

  // ร่าง: หยุดพิมพ์ 1.5 วินาทีแล้วบันทึกเอง
  const draft = post?.status === "draft";
  useEffect(() => {
    if (!draft || state !== "dirty" || error) return;
    const timer = setTimeout(save, 1500);
    return () => clearTimeout(timer);
  }, [d, draft, state, error, save]);
  // บันทึกไม่ผ่าน: แก้อะไรต่อแล้วลองใหม่
  useEffect(() => setError(null), [d]);
  useEffect(() => {
    if (state === "saved") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [state]);

  if (loadError) return <LoadError message={loadError} onRetry={load} />;
  if (!d || !post) return <Loading />;

  const setBlock = (bid: number, patch: object) => change({ blocks: d.blocks.map((b) => (b.id === bid ? ({ ...b, ...patch } as Block) : b)) });
  const insert = (b: PostBlock) => {
    const at = d.blocks.findIndex((x) => x.id === on);
    const next = { ...b, id: seq++ };
    const blocks = [...d.blocks];
    blocks.splice(at < 0 ? blocks.length : at + 1, 0, next);
    change({ blocks });
    setOn(next.id);
  };
  const move = (i: number, by: number) => {
    const blocks = [...d.blocks];
    [blocks[i], blocks[i + by]] = [blocks[i + by], blocks[i]];
    change({ blocks });
  };
  async function pickImage(file: File | undefined, done: (key: string) => void) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      done((await upload<{ key: string }>("/admin/posts/image", await compressImage(file, 1600, { name: "post" }))).key);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const add = (k: PostBlock["t"]) => (k === "btn" ? insert({ t: "btn", text: "", url: "" }) : k !== "img" ? insert({ t: k, text: "" }) : undefined);

  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const publish = () =>
    act(async () => {
      if (!(await save())) return;
      const at = when ? Math.floor(new Date(when).getTime() / 1000) : null;
      const r = await api<{ status: "published"; publish_at: number }>(`/admin/posts/${id}/publish`, { method: "POST", json: at ? { publish_at: at } : {} });
      setPost({ ...post, ...r });
      toast(at ? t("ตั้งเวลาขึ้นเว็บแล้ว") : t("ขึ้นเว็บแล้ว"));
    });
  const unpublish = () =>
    act(async () => {
      if (!(await ask({ title: t("เอาโพสต์นี้ลงจากเว็บ?"), body: t("โพสต์กลับไปเป็นร่าง ลิงก์เดิมจะเปิดไม่ได้"), ok: t("เอาลง"), danger: true }))) return;
      await api(`/admin/posts/${id}/unpublish`, { method: "POST" });
      setPost({ ...post, status: "draft" });
      toast(t("เอาลงจากเว็บแล้ว"));
    });
  const remove = () =>
    act(async () => {
      if (!(await ask({ title: t("ลบร่างนี้?"), body: d.title || t("ยังไม่มีชื่อ"), ok: t("ลบ"), danger: true }))) return;
      setState("saved");
      await api(`/admin/posts/${id}`, { method: "DELETE" });
      navigate("/admin/posts");
    });

  const url = `${SITE_ORIGINS.customer}/web/news/${d.slug}`;
  const live = !draft && (post.publish_at ?? 0) * 1000 <= Date.now();
  const label = draft
    ? state === "saved"
      ? t("ร่าง บันทึกแล้ว")
      : state === "saving"
        ? t("กำลังบันทึก…")
        : t("ร่าง ยังไม่ได้บันทึก")
    : state === "saved"
      ? live
        ? t("อยู่บนเว็บ")
        : t("ขึ้นเว็บ {0}", { 0: dayTime(post.publish_at!) })
      : t("มีการแก้ที่ยังไม่ขึ้นเว็บ");

  return (
    <div className="pe">
      <header className="pe-top">
        <div className="pe-name">
          <Link href="/admin/posts" className="adm-back">
            <Icon name="back" size={20} />
            {t("ข่าวบนเว็บกลาง")}
          </Link>
          <span role="status" className={`adm-tag ${state !== "saved" ? "warn" : live ? "ok" : ""}`}>
            {label}
          </span>
        </div>
        <div className="pe-acts">
          <div className="adm-size" role="group" aria-label={t("ขนาดตัวอย่าง")}>
            <button className={narrow ? "" : "on"} aria-pressed={!narrow} onClick={() => setNarrow(false)}>
              <Icon name="pc" size={18} />
              {t("คอม")}
            </button>
            <button className={narrow ? "on" : ""} aria-pressed={narrow} onClick={() => setNarrow(true)}>
              <Icon name="phone" size={18} />
              {t("มือถือ")}
            </button>
          </div>
          {draft ? (
            <button className="btn primary" disabled={busy} onClick={publish}>
              {when ? t("ตั้งเวลาขึ้นเว็บ") : t("ขึ้นเว็บเลย")}
            </button>
          ) : (
            <>
              {live && (
                <a className="btn" href={url} target="_blank" rel="noopener">
                  {t("เปิดดู")}
                </a>
              )}
              <button className="btn primary" disabled={busy || state === "saved"} onClick={save}>
                {t("บันทึกการแก้")}
              </button>
            </>
          )}
        </div>
      </header>
      <ErrorBox message={error} />
      <div className="pe-body">
        <div className="pe-desk">
          <div className="pe-tools" role="toolbar" aria-label={t("เพิ่มลงในโพสต์")}>
            {(Object.keys(NAME) as PostBlock["t"][]).map((k) =>
              k === "img" ? (
                <label key={k} className="pe-file">
                  <Icon name="plus" size={18} />
                  {t(NAME[k])}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={busy}
                    onChange={(e) => {
                      pickImage(e.target.files?.[0], (key) => insert({ t: "img", key, alt: "" }));
                      e.target.value = "";
                    }}
                  />
                </label>
              ) : (
                <button key={k} disabled={d.blocks.length >= POST_BLOCKS_MAX} onClick={() => add(k)}>
                  <Icon name="plus" size={18} />
                  {t(NAME[k])}
                </button>
              )
            )}
          </div>
          <article className={`pe-paper ${narrow ? "narrow" : ""}`}>
            <span className="pe-meta">{t(POST_CATEGORIES[d.category])}</span>
            <textarea
              className="pe-title"
              aria-label={t("ชื่อโพสต์")}
              placeholder={t("ชื่อโพสต์")}
              rows={1}
              maxLength={POST_TITLE_MAX}
              value={d.title}
              onChange={(e) => change({ title: e.target.value.replace(/\n/g, " ") })}
            />
            {d.blocks.map((b, i) => (
              <section
                key={b.id}
                className={`pe-block k-${b.t} ${on === b.id ? "on" : ""}`}
                aria-label={t(NAME[b.t])}
                onClick={() => setOn(b.id)}
                onFocusCapture={() => setOn(b.id)}
              >
                {b.t === "img" ? (
                  <>
                    <img src={imgSrc(b.key)} alt={b.alt} />
                    <input
                      className="input"
                      aria-label={t("คำบรรยายรูป")}
                      placeholder={t("รูปนี้คืออะไร (อ่านให้คนที่มองไม่เห็นรูป)")}
                      maxLength={160}
                      value={b.alt}
                      onChange={(e) => setBlock(b.id, { alt: e.target.value })}
                    />
                  </>
                ) : b.t === "btn" ? (
                  <div className="pe-btn">
                    <input
                      aria-label={t("ข้อความบนปุ่ม")}
                      placeholder={t("ข้อความบนปุ่ม")}
                      maxLength={40}
                      value={b.text}
                      onChange={(e) => setBlock(b.id, { text: e.target.value })}
                    />
                    <input
                      className="input"
                      aria-label={t("ลิงก์ของปุ่ม")}
                      placeholder="https:// หรือ /"
                      value={b.url}
                      onChange={(e) => setBlock(b.id, { url: e.target.value })}
                    />
                  </div>
                ) : (
                  <textarea
                    aria-label={t(NAME[b.t])}
                    placeholder={t(NAME[b.t])}
                    rows={1}
                    value={b.text}
                    onChange={(e) => setBlock(b.id, { text: e.target.value })}
                  />
                )}
                {on === b.id && (
                  <div className="pe-move">
                    <button disabled={i === 0} onClick={() => move(i, -1)}>
                      <Icon name="up" size={18} />
                      {t("เลื่อนขึ้น")}
                    </button>
                    <button disabled={i === d.blocks.length - 1} onClick={() => move(i, 1)}>
                      <Icon name="chev" size={18} />
                      {t("เลื่อนลง")}
                    </button>
                    <button className="del" onClick={() => change({ blocks: d.blocks.filter((x) => x.id !== b.id) })}>
                      {t("ลบ")}
                    </button>
                  </div>
                )}
              </section>
            ))}
            {d.blocks.length === 0 && <span className="adm-help">{t("กดปุ่มด้านบนเพื่อเพิ่มเนื้อหา")}</span>}
          </article>
        </div>
        <aside className="pe-side" aria-label={t("ตั้งค่าโพสต์")}>
          <label className="field">
            {t("หมวด")}
            <select className="input" value={d.category} onChange={(e) => change({ category: e.target.value as PostCategory })}>
              {Object.entries(POST_CATEGORIES).map(([k, n]) => (
                <option key={k} value={k}>
                  {t(n)}
                </option>
              ))}
            </select>
          </label>
          <div className="stack" style={{ gap: 8 }}>
            <strong>{t("ปก")}</strong>
            <div className={`pe-cover ${d.category}`}>
              {d.cover_key ? (
                <img src={imgSrc(d.cover_key)} alt="" />
              ) : (
                <span>
                  {d.cover_big || t(POST_CATEGORIES[d.category])}
                  <small>{d.cover_small}</small>
                </span>
              )}
            </div>
            <div className="pe-row">
              <label className="btn sm pe-file">
                {d.cover_key ? t("เปลี่ยนรูป") : t("ใส่รูป")}
                <input
                  type="file"
                  accept="image/*"
                  disabled={busy}
                  onChange={(e) => {
                    pickImage(e.target.files?.[0], (key) => change({ cover_key: key }));
                    e.target.value = "";
                  }}
                />
              </label>
              {d.cover_key && (
                <button className="btn sm" onClick={() => change({ cover_key: null })}>
                  {t("ใช้ตัวหนังสือแทน")}
                </button>
              )}
            </div>
            {!d.cover_key && (
              <>
                <input
                  className="input"
                  aria-label={t("ตัวใหญ่บนปก")}
                  placeholder={t("ตัวใหญ่บนปก")}
                  maxLength={14}
                  value={d.cover_big}
                  onChange={(e) => change({ cover_big: e.target.value })}
                />
                <input
                  className="input"
                  aria-label={t("ตัวเล็กบนปก")}
                  placeholder={t("ตัวเล็กบนปก")}
                  maxLength={40}
                  value={d.cover_small}
                  onChange={(e) => change({ cover_small: e.target.value })}
                />
              </>
            )}
          </div>
          <label className="field">
            {t("คำโปรยในหน้ารวม")}
            <textarea className="input" rows={3} maxLength={POST_EXCERPT_MAX} value={d.excerpt} onChange={(e) => change({ excerpt: e.target.value })} />
          </label>
          <label className="field">
            {t("ที่อยู่โพสต์")}
            <input
              className="input"
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={60}
              value={d.slug}
              onChange={(e) => change({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })}
            />
            <span className="adm-help" style={{ overflowWrap: "anywhere" }}>
              {url.replace("https://", "")}
            </span>
          </label>
          {draft && (
            <label className="field">
              {t("ขึ้นเว็บเมื่อ (เว้นว่าง = ทันที)")}
              <input className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
            </label>
          )}
          <label className="adm-tick">
            <input type="checkbox" checked={d.pinned} onChange={(e) => change({ pinned: e.target.checked })} />
            {t("ปักไว้บนสุดของหน้าข่าว")}
          </label>
          {live && (
            <Link
              className="btn"
              href={`/admin/broadcast?title=${encodeURIComponent(d.title.slice(0, 60))}&body=${encodeURIComponent(`${d.excerpt}\n${url}`.trim())}`}
            >
              {t("แจ้งเรื่องนี้ในแอปด้วย")}
            </Link>
          )}
          {draft ? (
            <button className="btn danger" disabled={busy} onClick={remove}>
              {t("ลบร่าง")}
            </button>
          ) : (
            <button className="btn danger" disabled={busy} onClick={unpublish}>
              {t("เอาลงจากเว็บ")}
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}
