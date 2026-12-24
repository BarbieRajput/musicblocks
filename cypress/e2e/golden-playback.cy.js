// Plays real projects through the Play button and compares every note handed to the
// synth with a saved recording, so a change to what a project sounds like fails here.
//
// If a change to playback is intended, update the recording and review its diff:
//   npm start
//   npx cypress run --spec cypress/e2e/golden-playback.cy.js --env updateGolden=true

const GOLDEN_FILE = "cypress/fixtures/golden-playback.json";

const PROJECTS = [
    "duplicate-notes-minimal",
    "mute-two-mice",
    "current-interval-minimal",
    "19-edo-counterpoint-minimal",
    "just-5limit-polyrhythm-minimal"
];

const round = seconds => Number(seconds.toFixed(4));

// Mice run side by side, so the order between them can vary. Compare each on its own.
const groupByMouse = played => {
    const mice = {};
    played.forEach(({ turtle, line }) => {
        (mice[turtle] ??= []).push(line);
    });
    return Object.keys(mice)
        .sort((a, b) => a - b)
        .map(turtle => mice[turtle]);
};

describe("Golden playback", () => {
    before(() => {
        // A session saved by an earlier spec would load underneath these projects.
        cy.visit("http://127.0.0.1:3000");
        cy.clearLocalStorage();
        cy.reload();
        cy.waitForAppReady();
    });

    PROJECTS.forEach(project => {
        it(`plays ${project} as recorded`, () => {
            const played = [];

            cy.get("#load").click();
            cy.get("#myOpenFile").selectFile(`cypress/fixtures/${project}.tb`, { force: true });
            cy.get("#load-container").should("be.visible");
            cy.get("#load-container", { timeout: 30000 }).should("not.be.visible");

            cy.window().then(win => {
                const { logo, turtles } = win.ActivityContext.getActivity();
                cy.stub(logo.synth, "trigger").callsFake((turtle, notes, duration, instrument) => {
                    const end = round(turtles.ithTurtle(turtle).singer.turtleTime);
                    const pitches = [].concat(notes).join(" ");
                    played.push({
                        turtle,
                        line: `${pitches} for ${round(duration)}s until ${end}s on ${instrument}`
                    });
                    return Promise.resolve();
                });
            });

            cy.get("#play").click();
            cy.window({ timeout: 30000 }).should(win => {
                expect(played, "notes played").to.not.be.empty;
                expect(win.ActivityContext.getActivity().turtles.running()).to.be.false;
            });

            cy.readFile(GOLDEN_FILE).then(golden => {
                if (Cypress.env("updateGolden")) {
                    golden[project] = groupByMouse(played);
                    cy.writeFile(GOLDEN_FILE, JSON.stringify(golden, null, 4) + "\n");
                } else {
                    expect(groupByMouse(played)).to.deep.equal(golden[project]);
                }
            });
        });
    });
});
