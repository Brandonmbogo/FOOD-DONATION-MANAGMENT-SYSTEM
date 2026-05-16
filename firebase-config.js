const firebaseConfig = {
  apiKey: "AIzaSyCMTFZYK2m0MtYa5Rqc_g6akKLoqz4i0Qs",
  authDomain: "food-managment-system.firebaseapp.com",
  projectId: "food-managment-system",
  databaseURL: "https://food-managment-system-default-rtdb.firebaseio.com",
  storageBucket: "food-managment-system.firebasestorage.app",
  messagingSenderId: "608925277970",
  appId: "1:608925277970:web:3398849624a272978c1dcb"
};

function createRealtimeCollection(name) {
  return {
    async get() {
      const snapshot = await firebase.database().ref(name).once('value');
      const val = snapshot.val();
      if (!val) return { docs: [] };
      const docs = Object.keys(val).map((key) => ({
        id: key,
        data: () => ({ ...val[key], id: key })
      }));
      return { docs };
    },

    async add(data) {
      const ref = firebase.database().ref(name).push();
      await ref.set(data);
      return { id: ref.key };
    },

    doc(id) {
      const ref = firebase.database().ref(`${name}/${id}`);
      return {
        async get() {
          const snapshot = await ref.once('value');
          const value = snapshot.val();
          return { exists: value !== null, id, data: () => value };
        },
        async update(data) {
          await ref.update(data);
        },
        async delete() {
          await ref.remove();
        }
      };
    }
  };
}

function initializeFirebase() {
  if (!window.firebase) {
    console.error('Firebase SDK not loaded. Check your <script> tags load firebase before firebase-config.js.');
    return;
  }
  if (!firebase.apps || firebase.apps.length === 0) {
    firebase.initializeApp(firebaseConfig);
  }
  if (firebase.auth) {
    window.auth = firebase.auth();
  }
  if (firebase.database) {
    window.db = {
      collection(name) {
        return createRealtimeCollection(name);
      }
    };
  } else {
    console.error('Firebase Realtime Database SDK not loaded. Add the firebase-database-compat script.');
  }
}

initializeFirebase();