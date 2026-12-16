// הגדרות חיבור. כל עוד SUPABASE_URL ריק, האפליקציה רצה במצב מקומי (נתונים בדפדפן בלבד, לבדיקות).
window.BAR_CONFIG = {
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',
  // פתיחת אפליקציית ביט אחרי העתקת המספר. צריך לבדוק על טלפון אמיתי.
  BIT_ANDROID: 'intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=com.bnhp.payments.paymentsapp;end',
  BIT_IOS: '' // לא ידוע קישור פתיחה רשמי לאייפון: המספר מועתק והלקוח פותח את ביט בעצמו
};
