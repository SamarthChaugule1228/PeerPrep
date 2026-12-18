require('dotenv').config();
const mongoose = require('mongoose');
const Question = require('../models/Question');

async function seed() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is required');
  await mongoose.connect(process.env.MONGO_URI);
  await Question.updateOne({ title: 'Sum of Two Integers', version: 1 }, { $setOnInsert: {
    title: 'Sum of Two Integers', topic: 'DSA', difficulty: 'Beginner', version: 1, published: true,
    statement: 'Read two space-separated integers from standard input and print their sum. Each integer is between -1000000 and 1000000.',
    sampleCases: [{ input: '2 3\n', expectedOutput: '5\n' }, { input: '-3 1\n', expectedOutput: '-2\n' }],
    hiddenCases: [{ input: '0 0\n', expectedOutput: '0\n' }, { input: '1000000 1000000\n', expectedOutput: '2000000\n' }, { input: '-1000000 -1000000\n', expectedOutput: '-2000000\n' }],
    starterCode: { python: 'a, b = map(int, input().split())\nprint(a + b)\n', javascript: "const fs = require('fs');\nconst [a, b] = fs.readFileSync(0, 'utf8').trim().split(/\\s+/).map(Number);\nconsole.log(a + b);\n", cpp: '#include <iostream>\nusing namespace std;\nint main() { int a, b; cin >> a >> b; cout << a + b << "\\n"; }\n', java: 'import java.util.*;\npublic class Main { public static void main(String[] args) { Scanner s = new Scanner(System.in); System.out.println(s.nextInt() + s.nextInt()); } }\n' }
  } }, { upsert: true });
  console.log('Seed question is available');
  await mongoose.disconnect();
}
seed().catch(async err => { console.error(err.message); await mongoose.disconnect(); process.exitCode = 1; });
