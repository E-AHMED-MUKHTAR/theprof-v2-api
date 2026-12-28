# API contracts

Prefix every path with `/theprof/`. Send JSON or flat URL-encoded bodies. DELETE parameters are body fields. Send codes as strings to preserve leading zeros. Keep the custom.sid cookie from a successful login. Switching roles replaces the previous session. A success returns a message and the indicated fields. Errors return title and message. Use HTTP status for decisions.

| Method | Path                                   | Input                                                                                          | Success                                  |
| ------ | -------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------- |
| POST   | admin/Create/New/Teacher               | X-Admin-Key header, teacherNumber, teacherName, teacherPass                                    | 201 data                                 |
| POST   | admin/signOut/exist/session/admin      | current cookie                                                                                 | 200                                      |
| POST   | students/Request/New/Acceptance        | studentName, studentPhone, teacherCode, studentGrade, optional deviceID                        | 201 student                              |
| POST   | students/GetTeacherDataByCode          | studentCode, deviceID                                                                          | 200 data or waiting message only         |
| POST   | students/BuyMonth                      | studentCode, deviceID, studentGrade, id and student cookie                                     | 200 studentCash, boughtMonths            |
| POST   | students/signOut/exist/session/student | current cookie                                                                                 | 200                                      |
| POST   | teachers/login                         | teacherID, teacherPass                                                                         | 200 data                                 |
| POST   | teachers/logout/exist/session/teacher  | current cookie                                                                                 | 200                                      |
| POST   | teachers/Create/NewStudent             | studentname, studentNumber, studentgrade, studentcash                                          | 201 student                              |
| PUT    | teachers/Update/Student                | studentCode, studentName, studentNumber, studentGrade, studentCash, optional expectedUpdatedAt | 200 student                              |
| PUT    | teachers/Update/StudentActivationDate  | studentCode                                                                                    | 200 student                              |
| GET    | teachers/see/requested/from/student    | optional page and limit query parameters                                                       | 200 requested array                      |
| POST   | teachers/accept/requested/from/student | AcceptedCode                                                                                   | 200 requested object                     |
| POST   | teachers/Create/Month                  | grade, name, money, di, vi                                                                     | 201 availableMonths                      |
| POST   | teachers/Create/Lecture                | grade, monthId, exams, pdf, url                                                                | 201 availableClasses                     |
| POST   | teachers/Create/Slider                 | id, grade, monthId, img, ti, url                                                               | 201 teacherSlider                        |
| POST   | teachers/Create/Notification           | grade, msg, ti, optional img and vi                                                            | 201 teacherNotifications                 |
| DELETE | teachers/Delete/Month                  | grade, id                                                                                      | 200 availableMonths and availableClasses |
| DELETE | teachers/Delete/Lecture                | monthId, id, optional grade                                                                    | 200 availableClasses                     |
| DELETE | teachers/Delete/Slider                 | monthId, id, optional grade                                                                    | 200 teacherSlider                        |
| DELETE | teachers/Delete/Notification           | grade, id                                                                                      | 200 teacherNotifications                 |

Teacher operations after logout in the table require the teacher cookie. New passwords need at least eight trimmed characters and at most 72 UTF-8 bytes. Positive integer grades and identifiers accept digit strings. Amounts are nonnegative with up to 12 whole digits and two decimals. StudentCash is returned as a decimal string. Updating a student sets an absolute balance. Supply the last observed updatedAt as expectedUpdatedAt in UTC ISO format to reject stale edits. Pagination starts at 1 with default limit 50 and maximum 100 when enabled. Omitting both parameters preserves the full list.

Student login returns data with teacher (grade-specific months), slider, notifications and availableClasses (purchased lectures), plus the student fields. Teacher login returns data.teacher, totalStudents, activeStudents, expiredStudents, availableClassesCount and availableMonthsCount. Approval and renewal start one calendar month from now. An expired login returns 400. A pending request does not establish a student session.

## Purchase example

POST /theprof/students/BuyMonth with the student cookie and the same device used at login.

```json
{ "studentCode": "01234", "deviceID": "example-device", "studentGrade": 2, "id": 1 }
```

A successful purchase with a remaining balance of 12.5 and one month returns the following.

```json
{ "message": "تم شراء الشهر بنجاح", "studentCash": "12.5", "boughtMonths": ".1." }
```

Duplicate purchase, grade mismatch, stale edits and ambiguous deletes return 409. Re-read the current state before retrying. A missing session for teacher operations returns 401. Student access denials, incorrect password and insufficient balance return 403. Missing or out-of-scope records return 404. Invalid data returns 400, oversized requests 413 and throttling 429. YouTube failures use 404 for absent videos, 502 for upstream errors and 504 for timeouts. Unexpected errors use 500 or 503.
