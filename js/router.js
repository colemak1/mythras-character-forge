"use strict";
/* ================= ROUTER (hash-based) =================
   Everything the app does -- menus, campaigns, the character builder, Play
   Mode, the printable Sheet -- already flows through one seam: a state
   mutation followed by render() (see render.js). This router hooks into
   exactly that seam instead of bolting on a parallel navigation system:

   - After every render(), syncRouteFromState() recomputes the URL hash the
     *current* state implies (APPVIEW + whatever id it's showing) and writes
     it if it's changed. Every existing APP.* handler therefore gets a
     correct URL for free, with no per-handler changes.
   - On hashchange (back/forward, a pasted link, editing the address bar),
     applyRoute() parses the hash and drives the same loaders the existing
     handlers use (openCharUnified, loadCampaignViewUnified, boardLoad, ...)
     to reach that state, then renders. If the hash already matches what the
     current state would produce, the handler no-ops -- that's how it tells
     "the app just changed this itself" apart from a real navigation, with
     no separate suppression flag to keep in sync.

   Route scheme (deliberately one URL per *major screen*, not per wizard
   step -- see PR description):
     #/                              home / main menu
     #/world, #/world/atlas          public atlas of Sit’ota with its timeline
     #/world/atlas/<n|s|e>-<id>      the atlas with a nation, settlement or
                                      event selected (see js/atlas.js)
     #/world/<chapter>               public Sit’ota world guide chapters
     #/account                       account / sign in
     #/my-characters                 "My Characters" library
     #/my-campaigns                  "My Campaigns" list
     #/campaign/<id>                 a specific campaign
     #/campaign/<id>/board           that campaign's live Party Board
     #/character/new                 the in-progress, not-yet-identified draft
     #/character/<id>                a specific character in the builder
     #/character/<id>/play           that character in Play Mode
     #/character/<id>/sheet          that character's printable Sheet
     #/join/<code>                   accept a campaign invite link (see
                                      "Copy Invite Link" in campaignDetailHTML)
                                      -- a one-way trampoline, never a state
                                      currentRoute() reflects back to, since it
                                      always resolves onward to /account or
                                      /campaign/<id>
*/

function currentRoute(){
  if(APPVIEW==="world")return "/world/"+encodeURIComponent(WORLD_CHAPTER)+(WORLD_CHAPTER==="atlas"&&typeof WORLD_PLACE==="string"&&WORLD_PLACE?"/"+WORLD_PLACE:"");
  if(APPVIEW==="account")return "/account";
  if(APPVIEW==="library")return "/my-characters";
  if(APPVIEW==="campaigns")return "/my-campaigns";
  if(APPVIEW==="pits")return "/the-pits";
  if(APPVIEW==="campaign-setup")return CAMPAIGN_SETUP_EDIT&&CURRENT_CAMPAIGN_ID?"/campaign/"+encodeURIComponent(CURRENT_CAMPAIGN_ID)+"/settings":"/campaign/new";
  if(APPVIEW==="campaign")return CURRENT_CAMPAIGN_ID?"/campaign/"+encodeURIComponent(CURRENT_CAMPAIGN_ID):"/my-campaigns";
  if(APPVIEW==="board")return CURRENT_CAMPAIGN_ID?"/campaign/"+encodeURIComponent(CURRENT_CAMPAIGN_ID)+"/board":"/my-campaigns";
  if(APPVIEW==="character")return S._libId?"/character/"+encodeURIComponent(S._libId):"/character/new";
  if(APPVIEW==="play")return S._libId?"/character/"+encodeURIComponent(S._libId)+"/play":"/character/new";
  if(APPVIEW==="sheet")return S._libId?"/character/"+encodeURIComponent(S._libId)+"/sheet":"/character/new";
  if(APPVIEW==="wiki")return WIKI_CHAPTER?"/wiki/"+encodeURIComponent(WIKI_CHAPTER):"/wiki";
  return "/"; // menu
}
let ROUTER_BOOTING=false;
function syncRouteFromState(){
  // Auth callbacks can render the default menu before the saved session is
  // restored. Preserve the requested deep link until boot has routed it.
  if(ROUTER_BOOTING)return;
  const hash="#"+currentRoute();
  if(location.hash!==hash)location.hash=hash;
}
function parseRoute(hash){
  const path=(hash||"").replace(/^#/,"")||"/";
  let m;
  if(path==="/")return {view:"menu"};
  if(path==="/world")return {view:"world",chapterId:typeof atlasOn==="function"&&atlasOn()?"atlas":"welcome"};
  if((m=path.match(/^\/world\/atlas\/([nse]-[a-z0-9-]+)$/)))return {view:"world",chapterId:"atlas",place:m[1]};
  if((m=path.match(/^\/world\/([a-z-]+)$/)))return {view:"world",chapterId:m[1]};
  if(path==="/account")return {view:"account"};
  if(path==="/my-characters")return {view:"library"};
  if(path==="/my-campaigns")return {view:"campaigns"};
  if(path==="/the-pits")return {view:"pits"};
  if(path==="/campaign/new")return {view:"campaign-setup",campaignId:null};
  if((m=path.match(/^\/campaign\/([^/]+)\/settings$/)))return {view:"campaign-setup",campaignId:decodeURIComponent(m[1])};
  if((m=path.match(/^\/campaign\/([^/]+)\/board$/)))return {view:"board",campaignId:decodeURIComponent(m[1])};
  if((m=path.match(/^\/campaign\/([^/]+)$/)))return {view:"campaign",campaignId:decodeURIComponent(m[1])};
  if(path==="/character/new")return {view:"character",charId:null};
  if((m=path.match(/^\/character\/([^/]+)\/play$/)))return {view:"play",charId:decodeURIComponent(m[1])};
  if((m=path.match(/^\/character\/([^/]+)\/sheet$/)))return {view:"sheet",charId:decodeURIComponent(m[1])};
  if((m=path.match(/^\/character\/([^/]+)$/)))return {view:"character",charId:decodeURIComponent(m[1])};
  if((m=path.match(/^\/join\/([^/]+)$/)))return {view:"join",code:decodeURIComponent(m[1])};
  if(path==="/wiki")return {view:"wiki",chapterId:null};
  if((m=path.match(/^\/wiki\/([^/]+)$/)))return {view:"wiki",chapterId:decodeURIComponent(m[1])};
  return null;
}
// Loads a character by id into S, same normalization every existing opener
// (openCharToPlay/Edit/Sheet) already applies -- except when the id already
// matches what's in memory (S._libId), in which case it's reused as-is.
// That matters for back/forward specifically: Play Mode changes (damage,
// AP...) autosave through the same debounced cloud push as everywhere else
// (see scheduleCloudPush in cloud.js), so re-fetching on every back-navigation
// between, say, Play and the builder for the *same* character could briefly
// clobber an edit that hasn't finished its round trip yet. Re-fetch only
// when the id actually changes.
async function loadCharacterInto(charId){
  if(S._libId&&S._libId===charId)return true;
  const entry=await openCharUnified(charId);
  if(!entry)return false;
  let state=entry.state;
  // Account-scoped draft recovery is offered only to the current owner.
  // Another device may have changed the account copy, so recovery is explicit.
  if(cloudActive()&&entry.ownerId===AUTH_USER.id){
    let draft=null;
    try{draft=JSON.parse(localStorage.getItem(autosaveKey())||"null");}catch(e){}
    if(draft?.pendingCloud&&draft.S?._libId===entry.id){
      if(confirm("This browser has a local draft of this character whose account save was not confirmed. Restore that draft? Cancel opens the account copy.")){
        state=draft.S;
      }else{
        // The owner chose the account copy; don't offer the same stale draft again.
        try{draft.pendingCloud=false;localStorage.setItem(autosaveKey(),JSON.stringify(draft));}catch(e){}
      }
    }
  }
  S=Object.assign(freshState(),state);if(!Object.prototype.hasOwnProperty.call(state,"_creationFlowVersion"))S._creationFlowVersion=1;normalizeState();
  S._libId=entry.id;S.campaignId=entry.campaignId;S._ownerId=entry.ownerId;
  S._pendingClaim=(entry.ownerId==="local");
  return true;
}
function redirectHome(msg){
  APPVIEW="menu";MENU_MSG=msg||null;render();
}
async function applyRoute(route,opts){
  opts=opts||{};
  if(!route){redirectHome("That link doesn't match anything in the app.");return;}
  // Signed out: Characters and Campaign show a sign-in gate on their own
  // page; The Pits lobby handles signed-out itself (it can still fight
  // without a character). Everything else that needs an account goes there.
  if(!AUTH_USER&&!MOCK_AUTH&&["library","campaigns"].includes(route.view)){
    APPVIEW=route.view;render();if(!opts.cold)setTimeout(focusPageTitle,0);return;
  }
  if(!AUTH_USER&&!MOCK_AUTH&&!["menu","account","wiki","world","join","pits"].includes(route.view)){
    APPVIEW="account";AUTH_MSG={text:"Sign in to create and manage your characters and campaigns."};render();return;
  }
  switch(route.view){
    case "menu": APPVIEW="menu";render();break;
    case "world":
      // The atlas is its own page (js/atlas.js); a change of selection only
      // (back/forward between places) moves the map instead of rebuilding it.
      if(route.chapterId==="atlas"&&typeof atlasOn==="function"&&atlasOn()){
        const place=route.place||null;
        if(APPVIEW==="world"&&WORLD_CHAPTER==="atlas"&&atlasRouteTo(place))break;
        WORLD_PLACE=place;WORLD_CHAPTER="atlas";APPVIEW="world";render();window.scrollTo(0,0);break;
      }
      WORLD_CHAPTER=worldChapters().some(c=>c.id===route.chapterId)?route.chapterId:"welcome";
      APPVIEW="world";render();window.scrollTo(0,0);break;
    case "account": APPVIEW="account";render();break;
    case "library": APPVIEW="library";LIB_CACHE=null;render();loadLibraryUnified();break;
    case "campaigns": APPVIEW="campaigns";CAMP_CACHE=null;render();loadCampaignsUnified();break;
    // practice.js loads after boot() starts; wait for it on a cold load.
    case "pits": if(typeof APP.toPits==="function")APP.toPits();else setTimeout(()=>APP.toPits&&APP.toPits(),0);break;
    case "campaign-setup": {
      CAMPAIGN_SETUP_DRAFT=null;CAMPAIGN_SETUP_EDIT=!!route.campaignId;CAMP_MSG=null;
      if(route.campaignId){
        CURRENT_CAMPAIGN_ID=route.campaignId;CAMPAIGN_VIEW=null;await loadCampaignViewUnified(route.campaignId);
        const camp=CAMPAIGN_VIEW?.campaign;
        if(!camp||!campIsGm(camp)){redirectHome("Only the campaign GM can edit these settings.");return;}
      }
      APPVIEW="campaign-setup";render();break;
    }
    case "campaign": {
      CURRENT_CAMPAIGN_ID=route.campaignId;APPVIEW="campaign";CAMPAIGN_VIEW=null;render();
      await loadCampaignViewUnified(route.campaignId);
      // loadCampaignViewUnified already leaves CAMPAIGN_VIEW.campaign null when
      // RLS blocks the row (not a member) or the id doesn't exist -- and
      // campaignDetailHTML() already renders a "Campaign not found" fallback
      // with a way back out for exactly that state, so there's nothing extra
      // to do here; a redirect would just be a second way of saying the same
      // thing less gracefully.
      break;
    }
    case "board": {
      CURRENT_CAMPAIGN_ID=route.campaignId;APPVIEW="board";BOARD_CHARS=null;CAMPAIGN_VIEW=null;render();
      await loadCampaignViewUnified(route.campaignId);
      if(!(CAMPAIGN_VIEW&&CAMPAIGN_VIEW.campaign)){redirectHome("That campaign isn't available — it may not exist, or you may need to sign in.");return;}
      boardLoad(route.campaignId);
      break;
    }
    case "character": {
      if(!route.charId){
        // Same account gate as APP.fromMenuNew() -- otherwise pasting/
        // bookmarking this URL would bypass the Main Menu's "sign in first"
        // check entirely.
        if(!AUTH_USER&&!MOCK_AUTH){redirectHome("Sign in first — creating a character needs an account.");return;}
        // A fresh cold load has nothing in memory to lose. A warm hashchange
        // (e.g. Back landing here) might: if the in-memory draft is *already*
        // the id-less one this route describes, keep it rather than wiping
        // whatever the player was mid-typing. Anything else (a real id
        // currently loaded, or a truly cold load) starts clean, same as
        // clicking "Create a character" from the Main Menu.
        if(opts.cold||S._libId)S=freshState();
        APPVIEW="character";render();break;
      }
      const ok=await loadCharacterInto(route.charId);
      if(!ok){redirectHome("That character isn't available — it may have been deleted, or you may need to sign in.");return;}
      if(cloudActive()&&S._ownerId!=null&&S._ownerId!==AUTH_USER.id){
        // The Character Builder has no read-only mode -- every field on
        // every step is a live editor. Rather than exposing that to someone
        // who isn't the owner (RLS would reject any write, but the UI would
        // misleadingly let them try), send them to the read-only Play view
        // instead, exactly like clicking a teammate's card on the Party
        // Board already does. Delegate directly rather than bouncing through
        // a second hashchange -- S is already loaded, and going via the hash
        // would hit the play case's "already loaded, nothing to do" fast
        // path and skip the VIEW_ONLY setup below entirely.
        return applyRoute({view:"play",charId:route.charId},opts);
      }
      APPVIEW="character";render();
      break;
    }
    case "play": {
      const ok=await loadCharacterInto(route.charId);
      if(!ok){redirectHome("That character isn't available — it may have been deleted, or you may need to sign in.");return;}
      // Recomputed on every entry, not just when the character actually had
      // to be (re)fetched -- cheap (isDmOfCampaign only ever runs for a
      // genuine other-owner view, never for the owner's own back/forward),
      // and it's what keeps this correct for the redirect above, where S is
      // already loaded before this case ever runs.
      const viewingOther=cloudActive()&&S._ownerId!=null&&S._ownerId!==AUTH_USER.id;
      VIEW_ONLY=viewingOther;
      VIEW_ONLY_IS_DM=viewingOther?await isDmOfCampaign(S.campaignId):false;
      VIEW_ONLY_OWNER_NAME=null; // unknown from a direct link; the banner already falls back to "a teammate"
      if(viewingOther)CURRENT_CAMPAIGN_ID=S.campaignId||CURRENT_CAMPAIGN_ID; // so "Back to Party Board" lands on the right one
      PLAY_RETURN_VIEW="menu";
      APPVIEW="play";XP_OPEN=false;render();
      break;
    }
    case "sheet": {
      const ok=await loadCharacterInto(route.charId);
      if(!ok){redirectHome("That character isn't available — it may have been deleted, or you may need to sign in.");return;}
      SHEET_RETURN_VIEW="library";
      APPVIEW="sheet";render();
      break;
    }
    case "join": {
      if(!CLOUD_ENABLED){redirectHome("Invite links need cloud sync configured for this copy of the app.");return;}
      if(!AUTH_USER){
        // Can't keep the code in the hash -- render() is about to rewrite it
        // to #/account via syncRouteFromState() the moment APPVIEW changes.
        // Stash it out-of-band instead (see stashPendingJoin/takePendingJoin
        // in cloud.js) so it survives both an in-place sign-in and a
        // sign-up's email-confirmation round trip (which reloads the page).
        stashPendingJoin(route.code);
        APPVIEW="account";AUTH_MSG={text:"Sign in to accept this campaign invite — you'll land right in it afterward."};render();
        return;
      }
      try{
        const res=await cloudJoinCampaign(route.code);
        if(!res){redirectHome("That invite link isn't valid — the code may be wrong, or the campaign may have been deleted.");return;}
        CURRENT_CAMPAIGN_ID=res.id;APPVIEW="campaign";CAMPAIGN_VIEW=null;render();
        await loadCampaignViewUnified(res.id);
      }catch(e){redirectHome("Could not join campaign: "+e.message);}
      break;
    }
    case "wiki": APPVIEW="wiki";WIKI_CHAPTER=route.chapterId||null;render();break;
  }
}
window.addEventListener("hashchange",async()=>{
  if(location.hash===("#"+currentRoute()))return; // echo of our own syncRouteFromState -- not a real navigation
  await applyRoute(parseRoute(location.hash),{cold:false});
  // Keyboard and screen-reader users land on the new page's title.
  if(typeof focusPageTitle==="function"&&["menu","library","campaigns","pits","wiki","world","account"].includes(APPVIEW))focusPageTitle();
});
// Boot sequence, replacing the old unconditional `initAuth();render();`.
// CLOUD_ENABLED sessions restore asynchronously (Supabase reads its saved
// session from localStorage), so a cold load of e.g. #/character/<id>/play
// has to wait for that before deciding whether the signed-in visitor is the
// owner -- otherwise the very first fetch would run as if signed out and
// (depending on how permissive an anonymous read is) either get rejected or,
// worse, show someone else's character for a moment while auth catches up.
async function boot(){
  // Supabase can resolve an email recovery redirect while getSession() is
  // running. Subscribe first so PASSWORD_RECOVERY is not lost on cold load.
  ROUTER_BOOTING=true;
  const initialHash=location.hash;
  const hadPendingJoin=!!localStorage.getItem(PENDING_JOIN_KEY);
  initAuth();
  if(typeof loadSiteHome==="function")loadSiteHome(); // site-wide Home quote and picture, read by everyone
  if(CLOUD_ENABLED){
    try{
      const {data}=await sb.auth.getSession();
      if(data&&data.session)await onSignedIn(data.session.user);
    }catch(e){/* best-effort -- initAuth's own listener still catches a later resolution */}
  }
  try{
    if(AUTH_RECOVERY){APPVIEW="account";render();return;}
    // A pending invite may already have been completed during sign-in.
    if(!hadPendingJoin||APPVIEW!=="campaign"||!CURRENT_CAMPAIGN_ID)
      await applyRoute(parseRoute(initialHash),{cold:true});
  }finally{
    ROUTER_BOOTING=false;
    syncRouteFromState();
  }
}
