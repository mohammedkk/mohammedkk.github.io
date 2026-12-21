# Security regression — 21 December 2026

Isolated Firebase emulator, synthetic accounts only. Not production network/billing measurements.

PASS Owner lists approved students
PASS Teacher lists own approved student registrations
PASS Teacher cannot list all profiles
PASS Teacher cannot read another teacher profile
PASS Student reads own profile
PASS Student cannot read another profile
PASS Student cannot promote own role
PASS Guest cannot read private data
PASS Blocked cannot read private data
PASS Teacher reads own class roster
PASS Teacher cannot read other roster
PASS Student cannot approve own membership
PASS Teacher cannot change another class membership
PASS Teacher cannot create an unscoped exam
PASS Teacher cannot create exam in another class
PASS Teacher creates own class exam
PASS Owner creates portal-wide exam
PASS Teacher writes question unlock
PASS Student reads assigned exam
PASS Other class cannot read exam
PASS Pending member cannot read exam
PASS No exam listing for student
PASS Teacher queries own exams
PASS Student cannot unlock questions before start
PASS Other class cannot register for exam
TIMING register ms 3409
PASS 100 simultaneous synthetic student registrations
PASS Duplicate attempt cannot replace registered record
PASS Teacher starts exam
PASS Registered member unlocks questions
PASS Other class cannot unlock questions
PASS Other class cannot upload photo
PASS Student cannot write marks
PASS Student cannot see another attempt
PASS Internet interruption: queue and reconnect
TIMING submission ms 1852
PASS 100 simultaneous submissions
PASS Submitted attempt immutable to student
PASS Teacher grades own student
PASS Teacher cannot grade outside class
PASS Other teacher cannot change result
PASS Student cannot edit personal marks
PASS Student reads own result
PASS Student cannot read another result
PASS Owner reads result
PASS 100 completed records verified
PASS Synthetic backup and restore, separate archive
PASS Teacher ends exam
PASS Student cannot unlock ended exam
TOTAL 47 / 47
PASS 100 signups 181 ms
PASS 100 sign-ins 234 ms
PASS duplicate email denied
