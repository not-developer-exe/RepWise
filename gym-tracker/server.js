import app from './server/app.js';
const port = process.env.PORT || 5001;
app.listen(port, () => console.log('JARVIS Fitness API listening on ' + port));