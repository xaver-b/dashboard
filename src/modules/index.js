import home from './home.js';
import calendar from './calendar.js';
import todos from './todos.js';
import schedule from './schedule.js';
import abi from './abi.js';
import finanzen from './finanzen.js';
import notes from './notes.js';
import habits from './habits.js';
import settings from './settings.js';
import more from './more.js';

export const MODULES = [home, calendar, todos, schedule, abi, finanzen, notes, habits, settings, more];
// Untere Leiste auf dem Handy (der Rest steckt unter „Mehr“)
export const TABBAR = ['heute', 'kalender', 'todos', 'stundenplan', 'mehr'];
