/* DigiSol Creative Studio · Brand Check render audit.
   The measuring functions below are copied unchanged from the Phase 4 audit (audit4.js, 16,480 renders, 0 fails):
   contrast (WCAG AA), minimum text size, Signal Arc collisions, safe zone, overflow and text collisions.
   CS4Audit(cv) audits one rendered canvas built by CS4.build. */
(function () {
  function parse(c){var m=c.match(/rgba?\(([^)]+)\)/);if(!m)return [0,0,0,0];var p=m[1].split(/[ ,\/]+/).filter(Boolean).map(Number);return [p[0],p[1],p[2],p.length>3?p[3]:1];}
  function over(top,bot){var a=top[3];return [top[0]*a+bot[0]*(1-a),top[1]*a+bot[1]*(1-a),top[2]*a+bot[2]*(1-a),1];}
  function lum(c){return [c[0],c[1],c[2]].map(function(v){v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);}).reduce(function(s,v,i){return s+v*[0.2126,0.7152,0.0722][i];},0);}
  function ratio(a,b){var x=lum(a),y=lum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);}
  function bgOf(el,stop){var layers=[],n=el;while(n&&n.nodeType===1){var c=parse(getComputedStyle(n).backgroundColor);if(c[3]>0){layers.push(c);if(c[3]>=1)break;}if(n===stop)break;n=n.parentElement;}
    var base=[255,255,255,1];for(var i=layers.length-1;i>=0;i--)base=over(layers[i],base);return base;}
  function textRects(node){var r=document.createRange();r.selectNodeContents(node);return [].slice.call(r.getClientRects()).filter(function(x){return x.width>0.5&&x.height>0.5;});}
  function inter(a,b){return Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));}
  function ringHit(c,rect0){var rect={left:Math.max(rect0.left,c.clip.left),right:Math.min(rect0.right,c.clip.right),top:Math.max(rect0.top,c.clip.top),bottom:Math.min(rect0.bottom,c.clip.bottom)};
    if(rect.left>=rect.right||rect.top>=rect.bottom)return false;var dx=Math.max(rect.left-c.x,0,c.x-rect.right),dy=Math.max(rect.top-c.y,0,c.y-rect.bottom),dmin=Math.hypot(dx,dy);
    var fx=Math.max(Math.abs(rect.left-c.x),Math.abs(rect.right-c.x)),fy=Math.max(Math.abs(rect.top-c.y),Math.abs(rect.bottom-c.y)),dmax=Math.hypot(fx,fy);
    return dmin<=c.r+c.w/2&&dmax>=c.r-c.w/2;}
  function blockOf(e){while(e&&getComputedStyle(e).display==='inline')e=e.parentElement;return e;}
  function auditOne(cv){
    var out={texts:0,contrast_fail:0,size_fail:0,arc_fail:0,safe_fail:0,overflow_fail:0,min_ratio:99,min_where:'',issues:[]};
    var cr=cv.getBoundingClientRect(),sc=cr.width/cv.offsetWidth,k=parseFloat(cv.dataset.k||'1'),minpx=parseFloat(cv.dataset.min||'0');
    var rings=[];cv.querySelectorAll('svg.cv-arc').forEach(function(s){var sr=s.getBoundingClientRect(),vb=s.viewBox.baseVal,f=sr.width/vb.width;
      s.querySelectorAll('circle').forEach(function(c){rings.push({x:sr.left+c.cx.baseVal.value*f,y:sr.top+c.cy.baseVal.value*f,r:c.r.baseVal.value*f,w:parseFloat(c.getAttribute('stroke-width'))*f,clip:sr});});});
    var safe=cv.dataset.safe?JSON.parse(cv.dataset.safe).map(function(s){return {left:cr.left+s[0]*sc-0.5,top:cr.top+s[1]*sc-0.5,right:cr.left+(s[0]+s[2])*sc+0.5,bottom:cr.top+(s[1]+s[3])*sc+0.5};}):null;
    var w=document.createTreeWalker(cv,NodeFilter.SHOW_TEXT,{acceptNode:function(n){return n.nodeValue.trim()&&!n.parentElement.closest('.ov,svg')?1:3;}}),n,items=[];
    while((n=w.nextNode())){var el=n.parentElement,rs=textRects(n);if(!rs.length)continue;items.push({n:n,el:el,rs:rs});}
    items.forEach(function(it){var el=it.el,cs=getComputedStyle(el),fs=parseFloat(cs.fontSize),fw=parseInt(cs.fontWeight,10)||400,isPh=!!el.closest('.ph');
      var bg=bgOf(el,cv),fg=parse(cs.color);if(fg[3]<1)fg=over(fg,bg);var r=ratio(fg,bg),disp=fs*k,large=disp>=24||(fw>=700&&disp>=18.66),need=large?3:4.5;
      var label=it.n.nodeValue.trim().slice(0,40);out.texts++;
      if(r<out.min_ratio){out.min_ratio=r;out.min_where=label;}
      if(r+1e-6<need){out.contrast_fail++;out.issues.push('contrast '+r.toFixed(2)+' < '+need+': '+label);}
      if(!isPh&&fs+0.05<minpx){out.size_fail++;out.issues.push('size '+fs+'px < '+minpx+': '+label);}
      it.rs.forEach(function(rect){
        if(!isPh&&rings.some(function(c){return ringHit(c,rect);})){out.arc_fail++;out.issues.push('behind arc: '+label);}
        if(rect.left<cr.left-0.5||rect.right>cr.right+0.5||rect.top<cr.top-0.5||rect.bottom>cr.bottom+0.5){out.overflow_fail++;out.issues.push('outside canvas: '+label);}
        if(safe&&!isPh&&!safe.some(function(s){return rect.left>=s.left&&rect.right<=s.right&&rect.top>=s.top&&rect.bottom<=s.bottom;})){out.safe_fail++;out.issues.push('outside safe zone: '+label);}
      });});
    // collisions between different text nodes
    for(var i=0;i<items.length;i++)for(var j=i+1;j<items.length;j++){if(items[i].el.contains(items[j].el)||items[j].el.contains(items[i].el))continue;if(blockOf(items[i].el)===blockOf(items[j].el))continue;
      var hit=items[i].rs.some(function(a){return items[j].rs.some(function(b){return inter(a,b)>4*sc*sc;});});
      if(hit){out.overflow_fail++;out.issues.push('text collision: '+items[i].n.nodeValue.trim().slice(0,24)+' / '+items[j].n.nodeValue.trim().slice(0,24));}}
    // logo and CTAs inside safe zone
    if(safe)cv.querySelectorAll('.cv-logo').forEach(function(l){var rect=l.getBoundingClientRect();if(!safe.some(function(s){return rect.left>=s.left&&rect.right<=s.right&&rect.top>=s.top&&rect.bottom<=s.bottom;})){out.safe_fail++;out.issues.push('logo outside safe zone');}
      if(rings.some(function(c){return ringHit(c,rect);})){out.arc_fail++;out.issues.push('logo behind arc');}});
    cv.querySelectorAll('.cv-logo').forEach(function(l){var lr=l.getBoundingClientRect();items.forEach(function(it){if(it.rs.some(function(x){return inter(x,lr)>4*sc*sc;})){out.overflow_fail++;out.issues.push('text over logo: '+it.n.nodeValue.trim().slice(0,24));}});
      cv.querySelectorAll('.ph-plate').forEach(function(p){if(inter(p.getBoundingClientRect(),lr)>4*sc*sc){out.overflow_fail++;out.issues.push('placeholder label over logo');}});});
    return out;}
  window.CS4Audit = auditOne;
})();
