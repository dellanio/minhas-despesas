// Ponto de entrada do SDK do Firebase empacotado no app (npm run build:web).
// Exporte aqui apenas o que app.js usa: o empacotador descarta o resto do SDK.
import { initializeApp } from 'firebase/app';
import {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence,
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, signOut, deleteUser, GoogleAuthProvider, signInWithCredential,
} from 'firebase/auth';
import { getFirestore, collection, doc, getDocs, onSnapshot, deleteDoc, writeBatch } from 'firebase/firestore';

export const A = { initializeApp };
export const Au = {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence,
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, signOut, deleteUser, GoogleAuthProvider, signInWithCredential,
};
export const F = { getFirestore, collection, doc, getDocs, onSnapshot, deleteDoc, writeBatch };
