/**
 * Builds a user-run "autofill" bookmarklet for an APPROVED application.
 *
 * How it stays within the rules:
 *  - it runs only when YOU click it, in your own browser, on a page you opened and are signed in to;
 *  - it only types values you approved into matching empty fields;
 *  - it never clicks submit, never touches CAPTCHAs, and highlights what it filled for you to check.
 * File inputs cannot be filled by scripts (browser security), so you attach the CV yourself.
 */

export interface AutofillField {
  key: string;
  value: string;
}

/** keyword patterns matched against a field's label / name / id / placeholder / autocomplete */
export const FIELD_PATTERNS: Record<string, string[]> = {
  first_name: ["first name", "firstname", "first_name", "given-name", "given name", "fname"],
  last_name: ["last name", "lastname", "last_name", "family-name", "surname", "lname"],
  full_name: ["full name", "fullname", "your name", "name"],
  email: ["email", "e-mail"],
  phone: ["phone", "mobile", "tel", "contact number"],
  location: ["location", "city", "current location", "address-level2"],
  linkedin: ["linkedin"],
  website: ["website", "portfolio", "github", "personal site", "url"],
  current_title: ["current title", "job title", "current role", "designation"],
  current_company: ["current company", "current employer", "company name", "organization"],
  years_experience: ["years of experience", "total experience", "experience (years)"],
  cover_letter: ["cover letter", "coverletter", "cover_letter", "message to the hiring", "additional information"],
};

export function buildAutofillScript(fields: AutofillField[]): string {
  const data = Object.fromEntries(fields.filter((f) => f.value && f.value.trim()).map((f) => [f.key, f.value]));
  const payload = JSON.stringify({ data, patterns: FIELD_PATTERNS });
  // Kept dependency-free and small; runs in the page context when the user clicks the bookmark.
  const body = `(function(){try{var P=${payload};var D=P.data,R=P.patterns,n=0;
function lab(el){var t=[el.name,el.id,el.placeholder,el.getAttribute('aria-label'),el.getAttribute('autocomplete')];
if(el.id){var l=document.querySelector('label[for="'+CSS.escape(el.id)+'"]');if(l)t.push(l.textContent);}
var p=el.closest('label');if(p)t.push(p.textContent);var w=el.closest('div,li,fieldset');if(w){var q=w.querySelector('label,legend');if(q)t.push(q.textContent);}
return t.filter(Boolean).join(' ').toLowerCase();}
function setv(el,v){var proto=el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
var s=Object.getOwnPropertyDescriptor(proto,'value').set;s.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
el.style.outline='2px solid #7c5cf5';el.style.background='#f5f3ff';n++;}
var els=[].slice.call(document.querySelectorAll('input,textarea'));
els.forEach(function(el){var ty=(el.type||'text').toLowerCase();
if(['hidden','file','submit','button','checkbox','radio','password','search'].indexOf(ty)>=0||el.disabled||el.readOnly||el.value)return;
var L=lab(el);var order=['first_name','last_name','email','phone','linkedin','website','current_title','current_company','years_experience','cover_letter','location','full_name'];
for(var i=0;i<order.length;i++){var k=order[i];if(!D[k])continue;if(k==='cover_letter'&&el.tagName!=='TEXTAREA')continue;
if(R[k].some(function(w){return L.indexOf(w)>=0;})){if(k==='full_name'&&/first|last|company|user/.test(L))continue;setv(el,D[k]);break;}}});
alert('ApplyMate filled '+n+' field(s). Please review every field, attach your CV file, and submit yourself.');}catch(e){alert('ApplyMate autofill could not run on this page: '+e.message);}})();`;
  return "javascript:" + encodeURIComponent(body.replace(/\n/g, ""));
}
