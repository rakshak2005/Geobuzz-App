// File generated with user-provided Firebase configuration
import 'package:firebase_core/firebase_core.dart' show FirebaseOptions;
import 'package:flutter/foundation.dart'
    show defaultTargetPlatform, kIsWeb, TargetPlatform;

class DefaultFirebaseOptions {
  static FirebaseOptions get currentPlatform {
    if (kIsWeb) {
      return web;
    }
    switch (defaultTargetPlatform) {
      case TargetPlatform.android:
        return android;
      case TargetPlatform.iOS:
        return ios;
      default:
        return web;
    }
  }

  static const FirebaseOptions web = FirebaseOptions(
    apiKey: 'AIzaSyDIaTKIw1gh5rOgR3IT5Nh7a_gnm1_EwQQ',
    appId: '1:952191417198:web:637ef3011db8f2ae079f7f',
    messagingSenderId: '952191417198',
    projectId: 'geobuzz-9c0dc',
    authDomain: 'geobuzz-9c0dc.firebaseapp.com',
    storageBucket: 'geobuzz-9c0dc.firebasestorage.app',
    measurementId: 'G-MTHBPJJW01',
  );

  static const FirebaseOptions android = FirebaseOptions(
    apiKey: 'AIzaSyDIaTKIw1gh5rOgR3IT5Nh7a_gnm1_EwQQ',
    appId: '1:952191417198:web:637ef3011db8f2ae079f7f',
    messagingSenderId: '952191417198',
    projectId: 'geobuzz-9c0dc',
    authDomain: 'geobuzz-9c0dc.firebaseapp.com',
    storageBucket: 'geobuzz-9c0dc.firebasestorage.app',
  );

  static const FirebaseOptions ios = FirebaseOptions(
    apiKey: 'AIzaSyDIaTKIw1gh5rOgR3IT5Nh7a_gnm1_EwQQ',
    appId: '1:952191417198:web:637ef3011db8f2ae079f7f',
    messagingSenderId: '952191417198',
    projectId: 'geobuzz-9c0dc',
    authDomain: 'geobuzz-9c0dc.firebaseapp.com',
    storageBucket: 'geobuzz-9c0dc.firebasestorage.app',
  );
}
