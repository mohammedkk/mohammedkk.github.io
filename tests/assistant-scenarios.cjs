const supportCases = [
 ["شلون احجز بورد مختبر القياسات؟","booking", "/exam/booking.html"],
 ["أريد أحجز لوحة بالمختبر","booking","/exam/booking.html"],
 ["جهاز المختبر خربان وين أبلغ؟","device-fault","/exam/devices.html"],
 ["وين اسجل حضور المختبر اليوم؟","attendance","/exam/attendance.html"],
 ["شلون اجتاز اختبار السلامة؟","safety","/exam/safety.html"],
 ["نسيت الباسورد وما اكدر ادخل","password","/account.html"],
 ["شلون اسوي شعبة واضيف بيها طلابي","class-add","/exam/teacher.html"],
 ["استاذي عطاني كود شلون انضم؟","class-join","/exam/me.html"],
 ["حسابي مستخدم واريد اتوثق طالب","verify-stu","/exam/me.html"],
 ["اني تدريسي واحتاج اوثق حسابي","verify-tch","/exam/teacher.html"],
 ["وين درجاتي؟","marks","/exam/me.html"],
 ["المحاكي ما ينفتح يقول حسابك تجريبي","sim-locked","/exam/me.html"],
 ["الاوسلسكوب ما يطلع موجة","scope","/vlab/scope/"],
 ["ما واصلني التحديث الجديد شسوي؟","app","/app.html"],
 ["وين اقرا PDF داخل المكتبة؟","library","/library.html"],
 ["شلون احفظ ملاحظاتي على الكتب؟","notes","/library.html"],
 ["انقطع النت وأنا بالامتحان، شسوي؟","exam-offline","/exam/me.html"],
 ["كيف أرسل رسالة خاصة لصاحبي؟","messages","/exam/me.html"]
];
const engineeringCases = [
 ["احسب ثابت الزمن RC اذا R=2000 ohm و C=50 uF","rc",["0.1","ثانية"]],
 ["احسب التيار اذا V=12 V و R=6 ohm","ohm",["2 A"]],
 ["احسب القدرة ثلاثية الطور V=400 V I=10 A PF=0.8","three-phase",["5.54","kW"]],
 ["شنو فرق PI و PID بالماتلاب؟","pid",["PI","PID","stepinfo"]],
 ["ما الفرق بين clipper و clamper؟","clipper",["القص","الإزاحة"]],
 ["اشرح half wave rectifier واستخدام المكثف","rectifier",["نصف","تموج"]],
 ["شلون ابدي PLC S7-1200؟","plc",["TIA Portal","Ladder"]],
 ["اردوينو LDR شلون اقراه؟","ldr",["analogRead","مقسم"]],
 ["محولة مثالية Np=1000 Ns=100 Vp=220 احسب Vs","transformer",["22 V"]],
 ["اريد عنوان مشروع PID مع MATLAB فقط بدون اجهزة","project",["MATLAB","محاكاة","PID"]],
 ["كيف اتأكد مجلة Scopus Q2 مجانية؟","publication",["Scopus","الرسوم","السنة"]],
 ["شلون اكتب تقرير تجربة قانون اوم؟","lab-report",["الهدف","النتائج","أوم"]]
];
module.exports={supportCases,engineeringCases};
