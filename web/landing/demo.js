/* (v372, v404) while paid plans are on the waitlist: every feature free and no prices shown. When paid plans open,
   set PAID_PLANS_OPEN to true here and in app.js. (A file of its own: the site's security policy runs no script
   written inside the page.) */
{
  const PAID_PLANS_OPEN = false;
  if (!PAID_PLANS_OPEN && !window.CASSIE_NO_DEMO) document.documentElement.classList.add('demo-free');
}
