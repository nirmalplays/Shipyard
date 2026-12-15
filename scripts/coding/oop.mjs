// Object-oriented programming.
import { M, T } from '../coding-bank.mjs';
export const sheet = 'oop';
export const meta = { title: 'OOP', blurb: 'Encapsulation, inheritance, polymorphism, SOLID and design patterns.', skill_topic: 'oop', sort: 42 };

export const problems = [
  M('oo-q-pillars', 'Basics', 'Encapsulation', 'easy', 'What is encapsulation?',
    ['Keeping an object\'s data private and exposing behaviour through methods', 'Making every field public', 'Inheriting from many classes', 'Writing code in one file'], 0, '', { must_do: true }),
  M('oo-q-polymorphism', 'Basics', 'Polymorphism', 'easy', '`shape.area()` works for Circle, Square and Triangle objects, each computing it differently. This is:',
    ['Polymorphism', 'Encapsulation', 'Abstraction only', 'Composition'], 0, ''),
  M('oo-q-overload-override', 'Basics', 'Overloading vs overriding', 'medium', 'What is the difference between overloading and overriding?',
    ['Overloading: same name, different parameters in one class; overriding: a subclass replaces a parent method', 'They are the same', 'Overriding happens at compile time only', 'Overloading needs inheritance'], 0, ''),
  M('oo-q-composition', 'Design', 'Composition over inheritance', 'medium', 'Why is "composition over inheritance" common advice?',
    ['Combining small objects is more flexible than deep class hierarchies that are hard to change', 'Inheritance is not allowed in modern languages', 'Composition is faster to run', 'It removes the need for interfaces'], 0, ''),
  M('oo-q-interface-abstract', 'Basics', 'Interface vs abstract class', 'medium', 'In Java, what can an abstract class have that an interface (traditionally) cannot?',
    ['Instance fields with state and constructors', 'Method declarations', 'Public methods', 'A name'], 0, 'A class can implement many interfaces but extend only one class.'),
  M('oo-q-srp', 'SOLID', 'Single responsibility', 'easy', 'A UserService class validates input, saves to the database, sends emails and formats PDFs. Which principle does it break?',
    ['Single Responsibility', 'Liskov Substitution', 'Interface Segregation', 'None'], 0, ''),
  M('oo-q-lsp', 'SOLID', 'Liskov substitution', 'hard', 'Square extends Rectangle, but setting the width of a Square also changes its height, which breaks code written for Rectangle. Which principle is violated?',
    ['Liskov Substitution', 'Open/Closed', 'Dependency Inversion', 'Single Responsibility'], 0, 'A subclass must work anywhere its parent is expected.'),
  M('oo-q-dip', 'SOLID', 'Dependency inversion', 'medium', 'OrderService creates `new MySqlDatabase()` inside itself. Dependency inversion suggests:',
    ['Depend on a Database interface and pass the implementation in', 'Use a global variable', 'Make the database static', 'Copy the database code into the service'], 0, 'It also makes testing with a fake database easy.'),
  M('oo-q-singleton', 'Patterns', 'Singleton', 'easy', 'What does the Singleton pattern ensure?',
    ['Only one instance of a class exists', 'A class has one method', 'Objects are immutable', 'Every class has one parent'], 0, 'Use sparingly: it is global state in disguise and makes testing harder.'),
  M('oo-q-factory', 'Patterns', 'Factory', 'medium', 'Which pattern hides which concrete class gets created behind a method like `createPaymentGateway(country)`?',
    ['Factory', 'Observer', 'Decorator', 'Adapter'], 0, ''),
  M('oo-q-observer', 'Patterns', 'Observer', 'medium', 'Which pattern lets many objects get notified when one object changes (like event listeners)?',
    ['Observer', 'Singleton', 'Builder', 'Strategy'], 0, ''),
  M('oo-q-strategy', 'Patterns', 'Strategy', 'medium', 'Choosing a sorting or pricing algorithm at runtime by passing in an object that implements it is the:',
    ['Strategy pattern', 'Factory pattern', 'Singleton pattern', 'Facade pattern'], 0, ''),
  T('oo-t-solid', 'SOLID', 'What does the O stand for?', 'easy', 'In SOLID, what principle does the O stand for? (Two words joined by a slash.)', ['Open/Closed', 'Open-Closed', 'Open Closed', 'open/closed principle'], 'Open for extension, closed for modification.'),
];
