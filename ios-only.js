/* ios-only.js (Mac/iOS team): home for NEW iOS-specific JS fixes, kept out of app.js.
   Loaded on every platform but no-ops immediately unless html carries ios-safari-web or
   ios-standalone (set by the detector script at the top of index.html). Mirrors the split
   already used for CSS (see ios.css). Add new iOS-only runtime fixes below as named
   functions, called only after the guard. */
(function(){
'use strict';
var html=document.documentElement;
if(!html.classList.contains('ios-safari-web')&&!html.classList.contains('ios-standalone'))return;

})();
