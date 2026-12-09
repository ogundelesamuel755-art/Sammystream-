const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_123";
const BOB_UID = "bob_456";
const ADMIN_EMAIL = "ogundelesamuel006@gmail.com";

const [emulatorHost, emulatorPortStr] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085").split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

test("Unauthenticated users cannot read or write any collection", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  await assertFails(unauthDb.collection("videos").where("visibility", "==", "published").get());
  await assertFails(unauthDb.collection("channels").where("accountStatus", "==", "active").get());
  await assertFails(unauthDb.collection("users_private").doc(ALICE_UID).get());
  await assertFails(unauthDb.collection("live_streams").where("status", "in", ["live", "scheduled"]).get());
});

test("PII isolation & privilege escalation prevention on users_private", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const now = new Date(Date.now() - 1000);

  // Alice cannot self-assign admin role
  await assertFails(
    aliceDb.collection("users_private").doc(ALICE_UID).set({
      userId: ALICE_UID,
      email: "alice@example.com",
      preferredLanguage: "English",
      preferredCurrency: "USD",
      timezone: "UTC",
      preferredQuality: "auto",
      subtitlesEnabled: true,
      role: "admin",
      createdAt: now,
      updatedAt: now,
    })
  );

  // Valid private profile creation
  await assertSucceeds(
    aliceDb.collection("users_private").doc(ALICE_UID).set({
      userId: ALICE_UID,
      email: "alice@example.com",
      preferredLanguage: "English",
      preferredCurrency: "USD",
      timezone: "UTC",
      preferredQuality: "auto",
      subtitlesEnabled: true,
      role: "user",
      createdAt: now,
      updatedAt: now,
    })
  );

  // Bob cannot read or modify Alice's private PII
  await assertFails(bobDb.collection("users_private").doc(ALICE_UID).get());
  await assertFails(
    bobDb.collection("users_private").doc(ALICE_UID).update({
      preferredLanguage: "French",
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Alice cannot escalate her role via update
  await assertFails(
    aliceDb.collection("users_private").doc(ALICE_UID).update({
      role: "admin",
      updatedAt: new Date(Date.now() - 500),
    })
  );
});

test("Channel creation, atomic subscription batch, and anti-tampering", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const now = new Date(Date.now() - 5000);

  await assertSucceeds(
    aliceDb.collection("channels").doc(ALICE_UID).set({
      ownerId: ALICE_UID,
      handle: "@alice",
      displayName: "Alice Studio",
      bio: "Global creator",
      avatarUrl: "",
      country: "Canada",
      primaryLanguage: "English",
      subscriberCount: 0,
      totalViews: 0,
      monetizationEnabled: false,
      estimatedEarningsUsd: 0.0,
      accountStatus: "active",
      createdAt: now,
      updatedAt: now,
    })
  );

  // Bob cannot arbitrarily inflate Alice's subscriberCount without a subscription doc
  await assertFails(
    bobDb.collection("channels").doc(ALICE_UID).update({
      subscriberCount: 1,
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Bob CAN atomically create subscription + increment subscriberCount in a batch
  const batch = bobDb.batch();
  batch.set(bobDb.collection("users_private").doc(BOB_UID).collection("subscriptions").doc(ALICE_UID), {
    userId: BOB_UID,
    channelId: ALICE_UID,
    channelName: "Alice Studio",
    channelAvatarUrl: "",
    notificationsEnabled: true,
    createdAt: new Date(Date.now() - 1000),
  });
  batch.update(bobDb.collection("channels").doc(ALICE_UID), {
    subscriberCount: 1,
    updatedAt: new Date(Date.now() - 1000),
  });
  await assertSucceeds(batch.commit());

  // Aligned list query succeeds, unfiltered query fails
  await assertSucceeds(bobDb.collection("channels").where("accountStatus", "==", "active").get());
  await assertFails(bobDb.collection("channels").get());
});

test("Video upload, comments, view/like increments, and query alignment", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const now = new Date(Date.now() - 5000);

  // Reject extra @DocumentId `id` field & future timestamp
  await assertFails(
    aliceDb.collection("videos").doc("vid_bad").set({
      id: "vid_bad",
      creatorId: ALICE_UID,
      creatorName: "Alice Studio",
      title: "Bad Video",
      category: "Cinema",
      tags: ["film"],
      country: "Global",
      language: "English",
      videoUrl: "https://example.com/v.mp4",
      durationSec: 120,
      shortFormat: false,
      visibility: "published",
      viewsCount: 0,
      likesCount: 0,
      dislikesCount: 0,
      commentsCount: 0,
      createdAt: now,
      updatedAt: now,
    })
  );

  await assertFails(
    aliceDb.collection("videos").doc("vid_future").set({
      creatorId: ALICE_UID,
      creatorName: "Alice Studio",
      title: "Future Video",
      category: "Cinema",
      tags: ["film"],
      country: "Global",
      language: "English",
      videoUrl: "https://example.com/v.mp4",
      durationSec: 120,
      shortFormat: false,
      visibility: "published",
      viewsCount: 0,
      likesCount: 0,
      dislikesCount: 0,
      commentsCount: 0,
      createdAt: new Date(Date.now() + 60000),
      updatedAt: now,
    })
  );

  // Valid video creation matching Kotlin repository
  await assertSucceeds(
    aliceDb.collection("videos").doc("vid_1").set({
      creatorId: ALICE_UID,
      creatorName: "Alice Studio",
      creatorAvatarUrl: "",
      title: "Global Cinema Reel",
      description: "First upload",
      category: "Cinema",
      tags: ["cinema", "global"],
      country: "Canada",
      language: "English",
      videoUrl: "https://example.com/video.mp4",
      thumbnailUrl: "",
      durationSec: 180,
      shortFormat: false,
      visibility: "published",
      viewsCount: 0,
      likesCount: 0,
      dislikesCount: 0,
      commentsCount: 0,
      createdAt: now,
      updatedAt: now,
    })
  );

  // Query alignment
  await assertSucceeds(bobDb.collection("videos").where("visibility", "==", "published").get());
  await assertSucceeds(aliceDb.collection("videos").where("creatorId", "==", ALICE_UID).get());
  await assertFails(bobDb.collection("videos").get());

  // Bob can view + like + comment
  await assertSucceeds(
    bobDb.collection("videos").doc("vid_1").update({
      viewsCount: 1,
      updatedAt: new Date(Date.now() - 1000),
    })
  );
  await assertSucceeds(
    bobDb.collection("videos").doc("vid_1").update({
      likesCount: 1,
      dislikesCount: 0,
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Bob cannot edit Alice's title
  await assertFails(
    bobDb.collection("videos").doc("vid_1").update({
      title: "Hijacked",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  await assertSucceeds(
    bobDb.collection("videos").doc("vid_1").collection("comments").doc("c_1").set({
      videoId: "vid_1",
      authorId: BOB_UID,
      authorName: "Bob",
      authorAvatarUrl: "",
      text: "Amazing film!",
      likesCount: 0,
      createdAt: new Date(Date.now() - 1000),
    })
  );

  await assertSucceeds(
    bobDb.collection("videos").doc("vid_1").collection("comments").where("videoId", "==", "vid_1").get()
  );
});

test("Live stream broadcast, live chat, reactions, and admin email verification guard", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const spoofedAdminDb = testEnv.authenticatedContext("spoof_uid", {
    email: ADMIN_EMAIL,
    email_verified: false,
  }).firestore();
  const verifiedAdminDb = testEnv.authenticatedContext("admin_uid", {
    email: ADMIN_EMAIL,
    email_verified: true,
  }).firestore();

  const now = new Date(Date.now() - 5000);

  await assertSucceeds(
    aliceDb.collection("live_streams").doc("stream_1").set({
      creatorId: ALICE_UID,
      creatorName: "Alice Studio",
      creatorAvatarUrl: "",
      title: "Live Acoustic Session",
      description: "Streaming worldwide",
      category: "Music & Live",
      country: "Global",
      playbackUrl: "",
      status: "live",
      viewerCount: 0,
      reactionsCount: 0,
      startedAt: now,
      createdAt: now,
      updatedAt: now,
    })
  );

  await assertSucceeds(
    bobDb.collection("live_streams").doc("stream_1").collection("chat").doc("msg_1").set({
      streamId: "stream_1",
      senderId: BOB_UID,
      senderName: "Bob",
      message: "Hello from Tokyo!",
      messageType: "chat",
      createdAt: new Date(Date.now() - 1000),
    })
  );

  await assertSucceeds(
    bobDb.collection("live_streams").doc("stream_1").collection("chat").where("streamId", "==", "stream_1").get()
  );

  // Spoofed unverified admin email MUST fail moderation
  await assertFails(
    spoofedAdminDb.collection("live_streams").doc("stream_1").update({
      status: "moderated",
      endedAt: new Date(Date.now() - 1000),
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Verified admin succeeds
  await assertSucceeds(
    verifiedAdminDb.collection("live_streams").doc("stream_1").update({
      status: "moderated",
      endedAt: new Date(Date.now() - 1000),
      updatedAt: new Date(Date.now() - 1000),
    })
  );
});
