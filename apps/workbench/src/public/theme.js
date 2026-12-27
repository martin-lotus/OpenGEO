function setupAppearance(){
 const appearance=document.querySelector('#appearance');
 const system=window.matchMedia('(prefers-color-scheme: dark)');
 let preference='system';
 try{preference=localStorage.getItem('geo-theme')||localStorage.getItem('geo-preview-theme');}catch{}
 let current=['light','dark'].includes(preference)?preference:'system';
 function applyTheme(){
  document.body.dataset.theme=current==='system'?(system.matches?'dark':'light'):current;
 }
 applyTheme();
 system.addEventListener('change',applyTheme);
 if(!appearance)return;
 appearance.value=current;
 appearance.onchange=()=>{
  current=appearance.value;
  applyTheme();
  try{localStorage.setItem('geo-theme',appearance.value);}catch{}
 };
}
if(typeof window!=='undefined'&&window.matchMedia)setupAppearance();
