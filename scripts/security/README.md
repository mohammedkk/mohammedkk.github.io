# Isolated access-control and capacity test

These tests only use a local Firebase demo project, never the production project or actual student records.
Requires Node 20+ and Java 21. In this directory, install dependencies with npm install; copy the reviewed deployment rules from ../../firestore.exam.deploy.rules to firestore.rules; run:
```
npx firebase emulators:exec --only firestore,auth --project demo-ee-security "npm test"
```
with firebase.json in this directory.

The 100-user exercise is a local emulator concurrency regression, not an internet production load benchmark. The backup exercise validates a synthetic copy/restore, not a managed production backup. The canonical firestore.exam.rules also contains the previously pending profile/chat feature; do not publish those unrelated rules accidentally. The deploy file is the reviewed production subset.
