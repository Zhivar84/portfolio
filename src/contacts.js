export const channels={
  email:['ایمیل','Email','name@example.com','<rect x="2.5" y="4.7" width="19" height="14.6" rx="2.8"/><path d="m3.5 6.3 7.1 5.4q1.4 1.1 2.8 0l7.1-5.4"/>'],
  telegram:['تلگرام','Telegram','@username','<path d="M21 3 3 10q-1.5.6 0 1.2L8 13l10-7-8 9v4l2.5-2.5L18 21z"/>'],
  phone:['تماس تلفنی','Phone','+98…','<path d="M6 3h2.5l2 5-2.8 2.7q1.3 3.5 5.6 5.6l2.7-2.8 5 2V18q0 3-3 3C10 20 4 14 3 6q0-3 3-3Z"/>'],
  github:['گیت‌هاب','GitHub','https://github.com/…','<path d="M8 18l-6-6 6-6m8 0 6 6-6 6M14 3l-4 18"/>'],
  linkedin:['لینکدین','LinkedIn','https://www.linkedin.com/in/…','<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 10v7m0-10v.2M11 17v-7m0 3c0-4 6-4 6 0v4"/>'],
  instagram:['اینستاگرام','Instagram','@username','<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17 7v.2"/>'],
  website:['وب‌سایت','Website','https://…','<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4" ry="9.5"/><path d="M3 12h18"/>']
};
export function destination(key,value){
  if(key==='email')return 'mailto:'+value;
  if(key==='telegram')return 'https://t.me/'+value.replace(/^@/,'');
  if(key==='instagram')return 'https://www.instagram.com/'+value.replace(/^@/,'')+'/';
  if(key==='phone')return 'tel:'+value.replace(/^09(?=\d{9}$)/,'+989');
  return /^https?:\/\//i.test(value)?value:'';
}
