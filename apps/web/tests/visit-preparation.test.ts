import { IDBFactory } from "fake-indexeddb";
import { expect, it } from "vitest";
import { openDb } from "../lib/db/idb";
import { DEMO_PROFILES, ProfileRepository } from "../lib/db/profiles";
import { EMPTY_EMERGENCY_CARD } from "../lib/plan/visitPreparation";

it("keeps tasks and card details with their own profile across a reload", async () => {
  const dbFactory = new IDBFactory();
  const db = await openDb(dbFactory);
  const profiles = new ProfileRepository(db, () => new Date("2026-12-09T04:00:00Z"));
  const [meera, arjun] = DEMO_PROFILES;
  await profiles.seedDemo();
  await profiles.setActive(meera.id);
  const task = { id: crypto.randomUUID(), text: "Bring the fictional report", dueDate: "2026-12-12", completed: false };
  await profiles.changeVisitTask(meera.id, { kind: "add", task });
  await profiles.changeVisitTask(meera.id, { kind: "add", task });
  await profiles.changeVisitTask(meera.id, { kind: "check", id: task.id, completed: true });
  await profiles.saveEmergencyCard(meera.id, { ...EMPTY_EMERGENCY_CARD, allergies: "Fictional test entry" });
  await expect(profiles.saveEmergencyCard(meera.id, { ...EMPTY_EMERGENCY_CARD, allergies: "a".repeat(161) })).rejects.toThrow();
  await profiles.setActive(arjun.id);
  await expect(profiles.changeVisitTask(meera.id, { kind: "remove", id: task.id })).rejects.toThrow();
  await expect(profiles.saveEmergencyCard(meera.id, EMPTY_EMERGENCY_CARD)).rejects.toThrow();
  db.close();

  const reopened = await openDb(dbFactory);
  const afterReload = new ProfileRepository(reopened);
  expect(await afterReload.get(meera.id)).toMatchObject({
    visitTasks: [{ ...task, completed: true }],
    emergencyCard: { allergies: "Fictional test entry", reviewedAt: "2026-12-09T04:00:00.000Z" },
  });
  expect(await afterReload.getActive()).toMatchObject({ id: arjun.id });
  expect((await afterReload.getActive())?.visitTasks).toBeUndefined();
  expect((await afterReload.getActive())?.emergencyCard).toBeUndefined();
  reopened.close();
});
