/* ALI Editor: Firebase Authentication, never stores GitHub credentials in the browser. */
import {initializeApp,getApps,getApp} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {firebaseConfig} from "/firebase-config.js";
const app=getApps().length?getApp():initializeApp(firebaseConfig);
const auth=getAuth(app);
const state={user:null};
const api={
 login:()=>signInWithPopup(auth,new GoogleAuthProvider()),
 logout:()=>signOut(auth),
 getToken:async()=>state.user?await state.user.getIdToken():null,
 getUser:()=>state.user,
 getEmail:()=>state.user?.email||null
};
window.ALIVisualAuth=api;
onAuthStateChanged(auth,user=>{
 state.user=user;
 window.dispatchEvent(new CustomEvent("ali-editor-auth-changed",{detail:{signedIn:!!user,email:user?.email||""}}));
});
window.dispatchEvent(new Event("ali-editor-auth-ready"));
