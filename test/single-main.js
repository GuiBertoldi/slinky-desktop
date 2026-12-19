'use strict';
// Usado por single-instance.js: mesma pasta de dados para duas copias.
const { app } = require('electron');
app.setPath('userData', process.env.DESK_TEST_UD);
app.on('second-instance', () => console.log('SECOND_INSTANCE_SEEN'));
require('../src/main.js');
