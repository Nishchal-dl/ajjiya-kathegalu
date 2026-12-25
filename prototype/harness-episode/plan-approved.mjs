// PROTOTYPE. The model's plan was out of book order, so this one is hand-edited (stands in for "a person approves").
import {writeJ} from './lib.mjs'; import {SENT,order} from './common.mjs';
const r=(a,b)=>SENT.slice(order(a),order(b)+1).map(s=>s.id);
writeJ('plan.json',{moment:'She secretly takes one leaf out of the Chaitanya Bhagavata and hides it under the firewood in the kitchen.',moment_src:['42.24','43.14'],
before:'She is so afraid of blame that she will not even look at a piece of paper in front of others.',after:'She holds a stolen page in her left hand while she cooks and looks at it inside her veil.',
big_question:'She wants to learn to read; if anyone finds out, she faces endless blame and harsh words.',
opening_src:[...r('31.6','31.10'),...r('31.17','32.4'),'40.10'],
scenes:[
{title:'The dream',place:'asleep, then awake with her eyes closed',action:'she dreams she is reading the Chaitanya Bhagavata, a book she has never seen, wakes in joy, and asks God to show her that book',src:['41.7','41.8','41.9','41.10','41.13','41.23','42.3','42.4','42.5'],link:'BUT she cannot read, so how would she even know which book it is?'},
{title:'The book arrives',place:'the kitchen',action:'while she cooks, her husband tells their son Bipin that the Chaitanya Bhagavata will stay here, and leaves it; she hurries to look and remembers it by its pictures',src:r('42.10','42.23').filter(x=>!['42.16','42.19'].includes(x)),link:'SO now that she knows the book, she does something she has never dared'},
{title:'One leaf',place:'the room, then the kitchen',action:'when the book is put away in the room she opens it and hides one leaf; frightened, she looks for a safe place and hides it under the firewood in the kitchen',src:['42.24','42.25','43.2','43.3','43.10','43.11','43.12','43.13','43.14'],link:'BUT she has the leaf and no time to look at it'},
{title:'Inside the veil',place:'the kitchen, cooking',action:'with chores all day and children waking at night there is no time, so she holds the leaf in her left hand while cooking and looks at it inside her veil; she hides one of her son\'s palm leaves too and compares the letters',src:['43.15','43.16','43.20','43.21','43.22','44.9','44.10','44.11','44.12','44.13','44.14','44.15'],link:''}]});
