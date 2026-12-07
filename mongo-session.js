import { BufferJSON, initAuthCreds, proto } from '@whiskeysockets/baileys';

// Baileys auth state stored in a MongoDB collection (Render free tier has no persistent disk).
export async function useMongoAuthState(col) {
  const enc = (d) => JSON.parse(JSON.stringify(d, BufferJSON.replacer));
  const write = (d, id) => col.replaceOne({ _id: id }, enc(d), { upsert: true });
  const read = async (id) => {
    const d = await col.findOne({ _id: id });
    if (!d) return null;
    delete d._id;
    return JSON.parse(JSON.stringify(d), BufferJSON.reviver);
  };
  const creds = (await read('creds')) || initAuthCreds();
  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const data = {};
          await Promise.all(ids.map(async (id) => {
            let v = await read(`${type}-${id}`);
            if (type === 'app-state-sync-key' && v) v = proto.Message.AppStateSyncKeyData.fromObject(v);
            data[id] = v;
          }));
          return data;
        },
        set: async (data) => {
          const tasks = [];
          for (const cat in data) for (const id in data[cat]) {
            const v = data[cat][id], key = `${cat}-${id}`;
            tasks.push(v ? write(v, key) : col.deleteOne({ _id: key }));
          }
          await Promise.all(tasks);
        },
      },
    },
    saveCreds: () => write(creds, 'creds'),
  };
}
