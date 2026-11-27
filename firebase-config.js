// ============================================
// Firebase Config
// واجهة الزبون (index.html) تقرأ القيم من هنا بدون تحميل مكتبة Firebase (أسرع)،
// ولوحة التحكم (admin.html) تحمّل المكتبة فيتم تهيئتها تلقائياً.
// ============================================
const firebaseConfig = {
  apiKey: "AIzaSyBRgu8FlDPmDDMTlowA-FVWZ8ojODoVrns",
  authDomain: "cava-top.firebaseapp.com",
  projectId: "cava-top",
  storageBucket: "cava-top.firebasestorage.app",
  messagingSenderId: "1064728619561",
  appId: "1:1064728619561:web:465d2a2e62e21d51f24a38"
};

var db, auth;
if (typeof firebase !== 'undefined') {
  firebase.initializeApp(firebaseConfig);
  db = firebase.firestore();
  auth = firebase.auth();

  // يخزن نسخة محلية من البيانات على الجهاز، فبالزيارة الثانية
  // المنيو بيبين فوراً حتى لو النت بطيء، وبيتحدث بالخلفية أول ما يتوفر اتصال
  db.enablePersistence({ synchronizeTabs: true }).catch(err => {
    console.warn('Offline cache not enabled:', err.code);
  });
}
