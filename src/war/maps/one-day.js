import oldTown from './old-town.json';

// One Day in Old Town: the ground of Old Town, fought over in another way (see ../operation.js). `goals` stand in for the places of the
// map: three machines (`lock`), the heart of the town, and two camps on each side where soldiers start. The machines find a free spot close
// to where they are written down here.
export default {
  ...oldTown, rule: 'operation', id: 'one-day', name: 'One Day', rounds: ['dawn'], op: {
    att: 1, heart: '★', need: 2, goals: [
      { id: '1', name: 'The Bridge', x: 124, z: -60, r: 26, stand: [15, 6], lock: 'bridge' }, { id: '2', name: 'The Guns', x: 34, z: 118, r: 26, lock: 'guns' }, { id: '★', name: 'Town Square', x: -20, z: -40, r: 34, stand: [7, 6] }, { id: '3', name: 'The Radio', x: 34, z: -196, r: 26, lock: 'radio' },
      { id: 'V', name: 'The Village', x: 290, z: 112, r: 46, camp: 1 }, { id: 'E', name: 'Bunker Hill', x: 238, z: -205, r: 38, camp: 1 }, { id: 'F', name: 'The Farm', x: -285, z: -152, r: 34, camp: 0 }, { id: 'W', name: 'The Windmill', x: -238, z: 162, r: 30, camp: 0 },
    ],
  },
};
