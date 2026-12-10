"use client";

import "@/lib/zodConfig";
import { createContext, useContext, useEffect, useState } from "react";
import type { PreparedQuestionChange } from "@/lib/consultation/questions";
import { ConsultationRepository } from "@/lib/db/consultations";
import { openDb } from "@/lib/db/idb";
import { PlanRepository } from "@/lib/db/plans";
import { DoseRepository } from "@/lib/db/doses";
import { NoteRepository } from "@/lib/db/notes";
import { ObservationRepository } from "@/lib/db/observations";
import { ExportRepository } from "@/lib/db/export";
import { confirmDeletion, type DeletionPreview, DeletionRepository } from "@/lib/db/deletion";
import { SymptomRepository } from "@/lib/db/symptoms";
import { SharingRepository } from "@/lib/db/sharing";
import { type LocaleCode, type Profile, ProfileRepository } from "@/lib/db/profiles";
import { type Session, SessionManager } from "@/lib/session/session";
import type { EmergencyCardDetails, VisitTaskChange } from "@/lib/plan/visitPreparation";

type Status = "loading" | "ready" | "unavailable";

type ProfileState = {
  status: Status;
  profiles: Profile[];
  active: Profile | null;
  error: string | null;
  session: SessionManager;
  consultations: ConsultationRepository | null;
  plans: PlanRepository | null;
  doses: DoseRepository | null;
  notes: NoteRepository | null;
  observations: ObservationRepository | null;
  exporter: ExportRepository | null;
  symptoms: SymptomRepository | null;
  sharing: SharingRepository | null;
  deletion: DeletionRepository | null;
  // What the last delete or reset removed, shown only in the session it finished in.
  deleted: { sid: string; text: string } | null;
  confirmDelete: (s: Session, preview: DeletionPreview, done: string) => Promise<void>;
  // Ayu's voice language; equals the screen language until the profile sets its own.
  voiceLocale: LocaleCode;
  openDemo: (locales?: { locale: LocaleCode; voiceLocale?: LocaleCode }) => Promise<boolean>;
  switchProfile: (id: string) => Promise<void>;
  setLocale: (locale: LocaleCode) => Promise<void>;
  setVoiceLocale: (locale: LocaleCode) => Promise<void>;
  changePreparedQuestions: (s: Session, change: PreparedQuestionChange) => Promise<void>;
  changeVisitTask: (s: Session, change: VisitTaskChange) => Promise<void>;
  saveEmergencyCard: (s: Session, details: EmergencyCardDetails) => Promise<void>;
};

const Ctx = createContext<ProfileState | null>(null);

const SAVE_FAILED = "Couldn't save this change. Nothing else was changed.";

// Records saved before voice language existed have no voiceLocale and use the screen language.
export const voiceLocaleFor = (p: Pick<Profile, "locale" | "voiceLocale"> | null): LocaleCode => p?.voiceLocale ?? p?.locale ?? "en-IN";

async function load() {
  const db = await openDb();
  const repo = new ProfileRepository(db);
  const [profiles, active] = await Promise.all([repo.list(), repo.getActive()]);
  return { repo, consultations: new ConsultationRepository(db), plans: new PlanRepository(db), doses: new DoseRepository(db), notes: new NoteRepository(db), observations: new ObservationRepository(db), exporter: new ExportRepository(db), symptoms: new SymptomRepository(db), sharing: new SharingRepository(db), deletion: new DeletionRepository(db), profiles, active };
}

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const [session] = useState(() => new SessionManager(null));
  const [repo, setRepo] = useState<ProfileRepository | null>(null);
  const [consultations, setConsultations] = useState<ConsultationRepository | null>(null);
  const [plans, setPlans] = useState<PlanRepository | null>(null);
  const [doses, setDoses] = useState<DoseRepository | null>(null);
  const [notes, setNotes] = useState<NoteRepository | null>(null);
  const [observations, setObservations] = useState<ObservationRepository | null>(null);
  const [exporter, setExporter] = useState<ExportRepository | null>(null);
  const [symptoms, setSymptoms] = useState<SymptomRepository | null>(null);
  const [sharing, setSharing] = useState<SharingRepository | null>(null);
  const [deletion, setDeletion] = useState<DeletionRepository | null>(null);
  const [deleted, setDeleted] = useState<{ sid: string; text: string } | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [active, setActive] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    load().then(
      (r) => {
        if (!live) return;
        setRepo(r.repo);
        setConsultations(r.consultations);
        setPlans(r.plans);
        setDoses(r.doses);
        setNotes(r.notes);
        setObservations(r.observations);
        setExporter(r.exporter);
        setSymptoms(r.symptoms);
        setSharing(r.sharing);
        setDeletion(r.deletion);
        setProfiles(r.profiles);
        setActive(r.active);
        session.switchTo(r.active?.id ?? null);
        setStatus("ready");
      },
      () => live && setStatus("unavailable"),
    );
    return () => {
      live = false;
    };
  }, [session]);

  const run = async (fn: (r: ProfileRepository) => Promise<void>) => {
    if (!repo) return;
    setError(null);
    try {
      await fn(repo);
    } catch {
      setError(SAVE_FAILED);
    }
  };

  const value: ProfileState = {
    status,
    profiles,
    active,
    error,
    session,
    consultations,
    plans,
    doses,
    notes,
    observations,
    exporter,
    symptoms,
    sharing,
    deletion,
    deleted,
    // Cancels the profile's in-flight work, deletes through `commit` (#26), then
    // reloads profiles. After a profile delete no profile is active; after a reset
    // the first demo profile is, as after "Open sample profiles" on a fresh install.
    confirmDelete: async (s, preview, done) => {
      if (!repo || !deletion) return;
      try {
        await confirmDeletion(session, s, (pid) => deletion.remove(preview, pid));
        const [list, act] = await Promise.all([repo.list(), repo.getActive()]);
        setProfiles(list);
        setActive(act);
        session.switchTo(act?.id ?? null);
        setDeleted({ sid: session.current().id, text: done });
      } catch (e) {
        // A switch during the delete may have let it commit; show the stored list either way.
        repo.list().then(setProfiles, () => undefined);
        throw e;
      }
    },
    // Resolves true only when this call activated the profile; a failed save reports through `error`.
    openDemo: async (locales) => {
      let activated = false;
      await run(async (r) => {
        let list = await r.seedDemo();
        if (!active && list[0]) {
          // The languages chosen during onboarding are saved on the profile this activates.
          if (locales) {
            const chosen = await r.setLocales(list[0].id, locales);
            list = list.map((p) => (p.id === chosen.id ? chosen : p));
          }
          const p = await r.setActive(list[0].id);
          session.switchTo(p?.id ?? null);
          setActive(p);
          activated = true;
        }
        setProfiles(list);
      });
      return activated;
    },
    switchProfile: (id) =>
      run(async (r) => {
        const p = await r.setActive(id);
        session.switchTo(p?.id ?? null);
        setActive(p);
      }),
    setLocale: (locale) =>
      run(async (r) => {
        if (!active) return;
        const p = await r.setLocale(active.id, locale);
        setActive(p);
        setProfiles((ps) => ps.map((x) => (x.id === p.id ? p : x)));
      }),
    voiceLocale: voiceLocaleFor(active),
    setVoiceLocale: (locale) =>
      run(async (r) => {
        if (!active) return;
        const p = await r.setVoiceLocale(active.id, locale);
        setActive(p);
        setProfiles((ps) => ps.map((x) => (x.id === p.id ? p : x)));
      }),
    changePreparedQuestions: async (s, change) => {
      if (!repo) throw new Error("Profile storage is unavailable.");
      const saved = await session.commit(s, (id) => repo.changePreparedQuestions(id, change));
      const mergeQuestions = (profile: Profile) => profile.id === saved.id
        ? { ...profile, preparedQuestions: saved.preparedQuestions }
        : profile;
      setActive((profile) => profile && mergeQuestions(profile));
      setProfiles((list) => list.map(mergeQuestions));
    },
    changeVisitTask: async (s, change) => {
      if (!repo) throw new Error("Profile storage is unavailable.");
      const saved = await session.commit(s, (id) => repo.changeVisitTask(id, change));
      const update = (p: Profile) => p.id === saved.id ? { ...p, visitTasks: saved.visitTasks } : p;
      setActive((p) => p && update(p));
      setProfiles((list) => list.map(update));
    },
    saveEmergencyCard: async (s, details) => {
      if (!repo) throw new Error("Profile storage is unavailable.");
      const saved = await session.commit(s, (id) => repo.saveEmergencyCard(id, details));
      const update = (p: Profile) => p.id === saved.id ? { ...p, emergencyCard: saved.emergencyCard } : p;
      setActive((p) => p && update(p));
      setProfiles((list) => list.map(update));
    },
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useProfiles(): ProfileState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useProfiles must be used inside ProfileProvider");
  return v;
}

// Current session for voice/review features; re-renders on every invalidation.
export function useSession(): Session {
  const { session } = useProfiles();
  const [s, setS] = useState(() => session.current());
  useEffect(() => session.subscribe((next) => setS(next)), [session]);
  return s;
}
