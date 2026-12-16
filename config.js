// הגדרות חיבור. כל עוד SUPABASE_URL ריק, האפליקציה רצה במצב מקומי (נתונים בדפדפן בלבד, לבדיקות).
window.BAR_CONFIG = {
  SUPABASE_URL: 'https://fjfjpeenoasfrjeqempd.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZqZmpwZWVub2FzZnJqZXFlbXBkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc0MTg3NDAsImV4cCI6MjExMjk5NDc0MH0.xw3H-Db4z9JiT-oe-4TBWzfANs_rtcRtaUcC12CP1aA', // מפתח anon ציבורי מטבעו
  // פתיחת אפליקציית ביט אחרי העתקת המספר. צריך לבדוק על טלפון אמיתי.
  BIT_ANDROID: 'intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=com.bnhp.payments.paymentsapp;end',
  BIT_IOS: '' // לא ידוע קישור פתיחה רשמי לאייפון: המספר מועתק והלקוח פותח את ביט בעצמו
};
