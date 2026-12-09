const supabaseUrl =
    "https://wosxlwsnkssergfvbzla.supabase.co";

const supabaseKey =
    "sb_publishable_6tO_oqxyRqx241aeypFqTw_JArFTo3-";

const supabaseClient =
    supabase.createClient(
        supabaseUrl,
        supabaseKey
    );
let aktuelleBenutzerRolle = null;
async function benutzerAnmelden() {
    const email = document.getElementById("loginEmail").value.trim();
    const passwort = document.getElementById("loginPasswort").value;

    const { error } = await supabaseClient.auth.signInWithPassword({
        email: email,
        password: passwort
    });

    if (error) {
        document.getElementById("loginFehler").textContent =
            "Anmeldung fehlgeschlagen. Bitte Zugangsdaten prüfen.";
        return;
    }

    document.getElementById("loginFehler").textContent = "";
    
 document.getElementById("loginBereich").style.display = "none";
document.getElementById("dienstplanBereich").style.display = "block";
const { data: { user } } = await supabaseClient.auth.getUser();

const { data: rollenDaten, error: rollenFehler } = await supabaseClient
    .from("benutzer_rollen")
    .select("rolle")
    .eq("user_id", user.id)
    .single();

if (rollenFehler || !rollenDaten) {
    document.getElementById("loginFehler").textContent =
        "Keine Benutzerberechtigung vorhanden.";
    await supabaseClient.auth.signOut();
    return;
}

aktuelleBenutzerRolle = rollenDaten.rolle;
document.getElementById("btnFuhrpark").style.display =
    (aktuelleBenutzerRolle === "fuhrpark" ||
     aktuelleBenutzerRolle === "admin")
        ? "block"
        : "none";

document.getElementById("btnAdmin").style.display =
    aktuelleBenutzerRolle === "admin"
        ? "block"
        : "none";
await initialisiereDienstplan();

}

document.addEventListener("DOMContentLoaded", function() {
    document.getElementById("loginButton")
        .addEventListener("click", benutzerAnmelden);
});
let aktuellerFahrer = "";
let aktuellesDatum = "";

/* ==========================
   STAMMDATEN
========================== */
let alleFahrer = [];
let fahrerStammdaten = [];
let fahrzeugStammdaten = [];
let wochenmatrix = [];
let abwesenheitsarten = [];
let plan = {};
let konfliktCallback = null;
let dienste = [];
let fehlzeiten = [];
let ausgewaehlteFehlzeitId = null;
const standortReihenfolge = [
    "Liesing",
    "Raasdorf",
    "Graz",
    "Spittal",
    "Wels",
    "Hall",
    "Dispo/ Fuhrpark"
];

/* ==========================
   HILFSFUNKTIONEN
========================== */

function getKey(fahrerName, datum) {
    return fahrerName + "_" + datum;
}

function findeStammdaten(name)
{
    return fahrerStammdaten.find(function (f) {
        return f.name === name;
    });
}
function istAbwesenheit(art) {

    return abwesenheitsarten.some(
        a =>
            a.bezeichnung === art
    );

}
function findeFehlzeit(fahrerName, datum) {
    return fehlzeiten.find(
        fehlzeit =>
            fehlzeit.fahrer === fahrerName &&
            fehlzeit.von <= datum &&
            fehlzeit.bis >= datum
    ) || null;
}
function findeDienstKonflikt(dienst, datum, aktuellerFahrer) {

    const wochentag = [
        "Sonntag", "Montag", "Dienstag",
        "Mittwoch", "Donnerstag",
        "Freitag", "Samstag"
    ][new Date(datum + "T00:00:00").getDay()];

    for (const fahrer of fahrerStammdaten) {

        if (fahrer.name === aktuellerFahrer) {
            continue;
        }

        if (findeFehlzeit(fahrer.name, datum)) {
            continue;
        }

        const eintrag = plan[getKey(fahrer.name, datum)];

        if (eintrag) {

            if (
                eintrag.art === "Dienst" &&
                eintrag.dienst === dienst
            ) {
                return fahrer.name;
            }

        } else {

            const matrix = wochenmatrix.find(
                w =>
                    w.fahrer === fahrer.name &&
                    w.wochentag === wochentag
            );

            if (matrix?.dienst === dienst) {
                return fahrer.name;
            }
        }
    }

    return null;
}
function istDienstVerplant(
    dienst,
    datum
) {
    // Aktive Zusatzdienste berücksichtigen
const istZusatzdienst = aktiveZusatzdienste.some(z =>
    z.datum === datum &&
    z.dienst === dienst &&
    z.status === "Aktiv"
);

if (istZusatzdienst) {
    return true;
}
const istGeteilt = aktiveDienstteilungen.some(
    teilung =>
        teilung.datum === datum &&
        teilung.dienst === dienst &&
        teilung.status === "Aktiv"
);

if (istGeteilt) {
    return true;
}
    for (const key in plan) {

        const eintrag =
            plan[key];

        const trenner =
            key.lastIndexOf("_");

        const fahrer =
            key.slice(
                0,
                trenner
            );

        const planDatum =
            key.slice(
                trenner + 1
            );

        if (
            planDatum === datum &&
            eintrag.art === "Dienst" &&
            eintrag.dienst === dienst &&
            !findeFehlzeit(
                fahrer,
                planDatum
            )
        ) {

            return true;

        }

    }

    return false;

}
function zeigeMeldung(text) {

    const meldung =
        document.getElementById(
            "meldung"
        );

    meldung.textContent =
        text;

    meldung.style.display =
        "block";

    setTimeout(() => {

        meldung.style.display =
            "none";

    }, 3000);
}
function toggleAdmin() {
    if (aktuelleBenutzerRolle !== "admin") {
        return;
    }

    const menu =
        document.getElementById(
            "adminMenu"
        );

    if (
        menu.style.display ===
        "none"
    ) {

        menu.style.display =
            "block";

    } else {

        menu.style.display =
            "none";

    }

}
function toggleFuhrpark() {
    if (
        aktuelleBenutzerRolle !== "fuhrpark" &&
        aktuelleBenutzerRolle !== "admin"
    ) {
        return;
    }
    const menu =
        document.getElementById(
            "fuhrparkMenu"
        );

    if (
        menu.style.display ===
        "none"
    ) {

        menu.style.display =
            "block";

    } else {

        menu.style.display =
            "none";

    }

}

function zeigeKonflikt(
    titel,
    text,
    buttonText,
    callback
) {

    konfliktCallback =
        callback;

    document.getElementById(
        "konfliktTitel"
    ).textContent =
        titel;

    document.getElementById(
        "konfliktText"
    ).innerHTML =
        text;

    document.getElementById(
        "konfliktButton"
    ).textContent =
        buttonText;

    document.getElementById(
        "konfliktOverlay"
    ).style.display =
        "flex";

}
function bestaetigeDplAenderung(
    fahrer,
    datum,
    alterWert,
    neuerWert,
    callback
) {

    const text =
        "Fahrer: " + fahrer + "<br>" +
        "Datum: " + datum + "<br><br>" +
        "Bisher: " + alterWert + "<br>" +
        "Neu: " + neuerWert + "<br><br>" +
        "Änderung wirklich speichern?";

    zeigeKonflikt(
        "Dienstplanänderung bestätigen",
        text,
        "Änderung speichern",
        callback
    );
}
function konfliktFortfahren() {

    document.getElementById(
        "konfliktOverlay"
    ).style.display = "none";

    if (konfliktCallback) {

        konfliktCallback();

    }

}

async function konfliktAbbrechen() {
    if (zellenInfoBestaetigungOffen) {
    zellenInfoBestaetigungOffen = false;
    konfliktCallback = null;

    document.getElementById("konfliktOverlay")
        .style.display = "none";

    document.getElementById("zellenInfoOverlay")
        .style.display = "flex";

    return;
}
if (teilungBestaetigungOffen) {
    teilungBestaetigungOffen = false;
konfliktCallback = null;
    if (zusatzdienstAufhebenSperre) {
    const sperre = zusatzdienstAufhebenSperre;
    zusatzdienstAufhebenSperre = null;

    await supabaseClient.rpc(
        "dpl_zelle_freigeben",
        {
            p_fahrer: sperre.fahrer,
            p_datum: sperre.datum
        }
    );
}
    document.getElementById("konfliktOverlay")
        .style.display = "none";

    await teilungSperrenFreigeben();

    document.getElementById("dienstteilungOverlay")
        .style.display = "flex";

    return;
}

    document.getElementById(
        "konfliktOverlay"
    ).style.display = "none";

    konfliktCallback = null;
    if (kontextEntfernenAktiv) {
    kontextEntfernenAktiv = false;

    await supabaseClient.rpc(
        "dpl_zelle_freigeben",
        {
            p_fahrer: aktuellerFahrer,
            p_datum: aktuellesDatum
        }
    );
}
if (teilungSperren.length > 0) {
    await teilungSperrenFreigeben();
}
    if (dragDropDaten) {
        await dragDropAbbrechen();
    }
}
/* ==========================
   FAHRER
========================== */
async function fahrerHinzufuegen() {
    const standortSelect =
        document.getElementById("neuFahrerStandort");

    standortSelect.innerHTML =
        '<option value="">Standort auswählen</option>';

    const { data, error } =
        await supabaseClient
            .from("Standorte")
            .select("name")
            .eq("aktiv", true);

    if (error) {
        console.log(error);
        zeigeMeldung("❌ Standorte konnten nicht geladen werden");
        return;
    }

    const standorte =
        (data || []).sort((a, b) => {
            const indexA = standortReihenfolge.indexOf(a.name);
            const indexB = standortReihenfolge.indexOf(b.name);

            return (
                (indexA === -1 ? 999 : indexA) -
                (indexB === -1 ? 999 : indexB)
            );
        });

    standorte.forEach(standort => {
        const option =
            document.createElement("option");

        option.value = standort.name;
        option.textContent = standort.name;

        standortSelect.appendChild(option);
    });

    document.getElementById("neuSortierung").value = "";
    document.getElementById("fahrerNeuOverlay").style.display = "flex";
}

async function aktualisiereNeuFahrerSortierung() {
    const standort =
        document.getElementById("neuFahrerStandort").value;

    const sortierungFeld =
        document.getElementById("neuSortierung");

    if (!standort) {
        sortierungFeld.value = "";
        return;
    }

    const { data, error } =
        await supabaseClient
            .from("Fahrer_Stammdaten")
            .select("sortierung")
            .eq("standort", standort);

    if (error) {
        console.log(error);
        sortierungFeld.value = "";
        zeigeMeldung("❌ Sortierung konnte nicht geladen werden");
        return;
    }

    const positionen =
        (data || [])
            .map(fahrer => Number(fahrer.sortierung))
            .filter(Number.isFinite);

    const letztePosition =
        positionen.length > 0
            ? Math.max(...positionen)
            : 0;

    sortierungFeld.value = letztePosition + 10;
}

function schliesseNeuenFahrer() {
    document.getElementById("fahrerNeuOverlay").style.display = "none";
}

async function fahrerSpeichern() {
    const familienname =
        document.getElementById("neuFamilienname").value.trim();

    const vorname =
        document.getElementById("neuVorname").value.trim();

    const chip =
        document.getElementById("neuChip").value.trim();

    const standort =
        document.getElementById("neuFahrerStandort").value;

    if (!familienname || !vorname || !chip || !standort) {
        zeigeMeldung("⚠️ Alle Felder ausfüllen");
        return;
    }

    const chipVorhanden =
        fahrerStammdaten.find(f => f.chip === chip);

    if (chipVorhanden) {
        zeigeMeldung("❌ Chipnummer bereits vergeben");
        return;
    }

    const fahrerVorhanden =
        fahrerStammdaten.find(
            f =>
                f.vorname?.toLowerCase() === vorname.toLowerCase() &&
                f.familienname?.toLowerCase() === familienname.toLowerCase()
        );

    if (fahrerVorhanden) {
        zeigeMeldung("❌ Fahrer existiert bereits");
        return;
    }

    // Vor dem Speichern nochmals berechnen, damit die Position aktuell ist.
    await aktualisiereNeuFahrerSortierung();

    const sortierung =
        Number(document.getElementById("neuSortierung").value);

    if (!Number.isFinite(sortierung)) {
        zeigeMeldung("❌ Sortierung konnte nicht berechnet werden");
        return;
    }

    const { error } =
        await supabaseClient
            .from("Fahrer_Stammdaten")
            .insert([
                {
                    familienname: familienname,
                    vorname: vorname,
                    chip: chip,
                    standort: standort,
                    sortierung: sortierung,
                    status: "Aktiv"
                }
            ]);

    if (error) {
        console.log(error);
        zeigeMeldung("❌ Fehler beim Speichern");
        return;
    }

    document.getElementById("neuFamilienname").value = "";
    document.getElementById("neuVorname").value = "";
    document.getElementById("neuChip").value = "";
    document.getElementById("neuFahrerStandort").value = "";
    document.getElementById("neuSortierung").value = "";

    schliesseNeuenFahrer();

    await ladeFahrer();
    fuelleStandorte();
    await ladeAlleFahrer();
    ladePlan();

    zeigeMeldung(
        `✅ Fahrer gespeichert · ${standort} · Position ${sortierung}`
    );
}

function fahrerStatusAendern() {

    const select =
        document.getElementById(
            "fahrerStatusSelect"
        );

    select.innerHTML = "";
    alleFahrer.forEach(
        fahrer => {

            const option =
                document.createElement(
                    "option"
                );

            option.value =
                fahrer.familienname;

            option.textContent =
    fahrer.vorname +
    " " +
    fahrer.familienname;

            select.appendChild(
                option
            );

        }
    );

    document.getElementById(
        "fahrerStatusOverlay"
    ).style.display = "flex";

}
function schliesseFahrerStatus() {

    document.getElementById(
        "fahrerStatusOverlay"
    ).style.display = "none";

}
async function fahrerStatusSpeichern() {

    const fahrerName =
        document.getElementById(
            "fahrerStatusSelect"
        ).value;

    const neuerStatus =
        document.getElementById(
            "fahrerStatusNeu"
        ).value;
    const statusDatum =
        document.getElementById(
            "fahrerStatusDatum").value;

    const { error } =
        await supabaseClient
            .from("Fahrer_Stammdaten")
            .update({

    status: neuerStatus,

    aktiv_ab:
        neuerStatus === "Aktiv"
            ? statusDatum
            : null,

    inaktiv_ab:
        neuerStatus === "Inaktiv"
            ? statusDatum
            : null

})
            .eq(
                "familienname",
                fahrerName
            );

    if (error) {

        console.log(error);

        zeigeMeldung(
            "❌ Fehler"
        );

        return;

    }

    await ladeFahrer();
await ladeAlleFahrer();
    zeigeMeldung(
        "✅ Status geändert"
    );

    schliesseFahrerStatus();

}

function fahrerInfo() {

    const select =
        document.getElementById(
            "fahrerInfoSelect"
        );

    select.innerHTML = "";
    document.getElementById(
    "fahrerInfoDaten"
).innerHTML = "";
    
const leerOption =
    document.createElement(
        "option"
    );

leerOption.value = "";

leerOption.textContent =
    "Bitte Fahrer auswählen";

select.appendChild(
    leerOption
);
    fahrerStammdaten.forEach(
        fahrer => {

            const option =
                document.createElement(
                    "option"
                );

            option.value =
                fahrer.familienname;

            option.textContent =
                fahrer.name;

            select.appendChild(
                option
            );

        }
    );

document.getElementById(
    "fahrerInfoOverlay"
).style.display = "flex";
}

function aktualisiereFahrerInfo() {

    const familienname =
          document.getElementById(
            "fahrerInfoSelect"
        ).value;
      
    const fahrer =
        fahrerStammdaten.find(
            f =>
                f.familienname === familienname
        );

    if (!fahrer) return;

document.getElementById(
    "fahrerInfoDaten"
).innerHTML =

    "<b>Vorname:</b> " +
    (fahrer.vorname || "") +

    "<br><br><b>Nachname:</b> " +
    (fahrer.familienname || "") +

    "<br><br><b>Chip:</b> " +
    (fahrer.chip || "") +

    "<br><br><b>Telefon privat:</b> " +
    (fahrer.telefon_privat || "-") +

    "<br><br><b>Telefon dienstlich:</b> " +
    (fahrer.telefon_dienstlich || "-") +

    "<br><br><b>E-Mail:</b> " +
    (fahrer.email || "-") +

    "<br><br><b>Adresse:</b> " +
    (fahrer.adresse || "-") +

    "<br><br><b>PLZ:</b> " +
    (fahrer.plz || "-") +

    "<br><br><b>Ort:</b> " +
    (fahrer.ort || "-") +

    "<br><br><b>Qualifikationen:</b> " +
    (fahrer.qualifikationen || "-") +

    "<br><br><b>Status:</b> " +
    (fahrer.status || "-");
}
function schliesseFahrerInfo() {

    document.getElementById(
        "fahrerInfoOverlay"
    ).style.display = "none";

    document.getElementById(
        "fahrerInfoDaten"
    ).innerHTML = "";

}
function fahrzeugInfo() {

    const select =
        document.getElementById(
            "fahrzeugInfoSelect"
        );

    select.innerHTML = "";

    const leerOption =
        document.createElement(
            "option"
        );

    leerOption.value = "";

    leerOption.textContent =
        "Bitte Fahrzeug auswählen";

    select.appendChild(
        leerOption
    );

    fahrzeugStammdaten.forEach(
        fahrzeug => {

            const option =
                document.createElement(
                    "option"
                );

            option.value =
                fahrzeug.interne_ID;

            option.textContent =
                fahrzeug.kennzeichen +
                " - " +
                fahrzeug.interne_ID;

            select.appendChild(
                option
            );

        }
    );

    document.getElementById(
        "fahrzeugInfoDaten"
    ).innerHTML = "";

    document.getElementById(
        "fahrzeugInfoOverlay"
    ).style.display = "flex";

}
function ladeDragDropFahrzeuge(bisherigesFahrzeug = "") {

    const select =
        document.getElementById("dragDropFahrzeug");

    if (!select) return;

    select.innerHTML = "";

    const leerOption = document.createElement("option");
    leerOption.value = "";
    leerOption.textContent = "Kein Fahrzeug ausgewählt";
    select.appendChild(leerOption);

    fahrzeugStammdaten.forEach(fahrzeug => {

        const option = document.createElement("option");

        option.value = fahrzeug.interne_ID;

        option.textContent =
            fahrzeug.kennzeichen +
            " - " +
            fahrzeug.interne_ID;

        select.appendChild(option);

    });

    select.value = bisherigesFahrzeug || "";
}
function aktualisiereFahrzeugInfo() {

    const fahrzeugID =
        document.getElementById(
            "fahrzeugInfoSelect"
        ).value;

    const fahrzeug =
        fahrzeugStammdaten.find(
            f =>
                String(
                    f.interne_ID
                ) === fahrzeugID
        );

    if (!fahrzeug) return;

    document.getElementById(
        "fahrzeugInfoDaten"
    ).innerHTML =

        "<b>Kennzeichen:</b> " +
        (fahrzeug.kennzeichen || "") +

        "<br><br><b>Interne ID:</b> " +
        (fahrzeug.interne_ID || "") +

        "<br><br><b>Kategorie:</b> " +
        (fahrzeug.kategorie || "") +

        "<br><br><b>Sitzplätze:</b> " +
        (fahrzeug.sitzplaetze || "-") +

        "<br><br><b>Ladeplätze:</b> " +
        (fahrzeug.ladeplaetze || "-") +
       
        "<br><br><b>Standort:</b> " +
        (fahrzeug.standort || "-") +

        "<br><br><b>Anhängerkupplung:</b> " +
        (
            fahrzeug.anhaengerkupplung
                ? "Ja"
                : "Nein"
        ) +

        "<br><br><b>Status:</b> " +
        (fahrzeug.status || "-");

}
function schliesseFahrzeugInfo() {
      document.getElementById(
            "fahrerInfoSelect"
        ).value;


    document.getElementById(
        "fahrzeugInfoOverlay"
    ).style.display = "none";

    document.getElementById(
        "fahrzeugInfoDaten"
    ).innerHTML = "";

}
document.getElementById(
    "fahrzeugInfoSelect"
).value = "";

/* ==========================
   MODAL
========================== */
let sperrIntervall = null;
let teilungSperren = [];
let teilungBestaetigungOffen = false;
let kontextEntfernenAktiv = false;
let zusatzdienstAufhebenSperre = null;
let zellenInfoBestaetigungOffen = false;
let teilungSperrIntervall = null;

let urspruenglicherPlanStand = null;
function starteSperrVerlaengerung(fahrer, datum) {

    if (sperrIntervall !== null) {
        clearInterval(sperrIntervall);
    }

    sperrIntervall = setInterval(async function () {

        const { data, error } = await supabaseClient.rpc(
            "dpl_zelle_sperren",
            {
                p_fahrer: fahrer,
                p_datum: datum
            }
        );

        if (error || data !== true) {
            clearInterval(sperrIntervall);
            sperrIntervall = null;

            zeigeMeldung(
                "⚠️ Bearbeitungssperre konnte nicht verlängert werden"
            );
        }

    }, 120000);
}
function starteTeilungSperrVerlaengerung() {
    if (teilungSperrIntervall !== null) {
        clearInterval(teilungSperrIntervall);
    }

    teilungSperrIntervall = setInterval(async function () {
        for (const sperre of teilungSperren) {
            const { data, error } = await supabaseClient.rpc(
                "dpl_zelle_sperren",
                {
                    p_fahrer: sperre.fahrer,
                    p_datum: sperre.datum
                }
            );

            if (error || data !== true) {
                clearInterval(teilungSperrIntervall);
                teilungSperrIntervall = null;

                zeigeMeldung(
                    "⚠️ Sperre der Dienstteilung konnte nicht verlängert werden"
                );
                break;
            }
        }
    }, 120000);
}
async function teilungSperrenFreigeben() {

    if (teilungSperrIntervall !== null) {
        clearInterval(teilungSperrIntervall);
        teilungSperrIntervall = null;
    }

    const sperren = [...teilungSperren];
    teilungSperren = [];

    for (const sperre of sperren) {
        const { error } = await supabaseClient.rpc(
            "dpl_zelle_freigeben",
            {
                p_fahrer: sperre.fahrer,
                p_datum: sperre.datum
            }
        );

        if (error) {
            console.error(
                "Dienstteilung: Sperre konnte nicht freigegeben werden",
                error
            );
        }
    }
}
async function zelleBearbeiten(name, datum) {
    const { data: sperreErhalten, error: sperrFehler } =
        await supabaseClient.rpc("dpl_zelle_sperren", {
            p_fahrer: name,
            p_datum: datum
        });

    if (sperrFehler) {
        console.error(sperrFehler);
        zeigeMeldung("❌ Bearbeitungssperre konnte nicht geprüft werden");
        return;
    }

if (!sperreErhalten) {

    const { data: sperrInfo, error: infoFehler } =
        await supabaseClient.rpc("dpl_sperre_info", {
            p_fahrer: name,
            p_datum: datum
        });

    if (infoFehler) {
        console.error(infoFehler);
    }

    const benutzer =
        sperrInfo?.[0]?.benutzer_name ||
        "einem anderen Disponenten";

    zeigeMeldung(
        "🔒 Diese Zelle wird bereits von " +
        benutzer +
        " bearbeitet."
    );

    return;
}
    aktuellerFahrer = name;
    aktuellesDatum = datum;
   starteSperrVerlaengerung(name, datum); 
await ladeDienste();
    const k = getKey(name, datum);
const wochentagMatrix = [
    "Sonntag",
    "Montag",
    "Dienstag",
    "Mittwoch",
    "Donnerstag",
    "Freitag",
    "Samstag"
][new Date(datum + "T00:00:00").getDay()];

const matrixStand = wochenmatrix.find(
    w =>
        w.fahrer === name &&
        w.wochentag === wochentagMatrix
);

urspruenglicherPlanStand = {
    id: plan[k]?.id || null,
    updated_at: plan[k]?.updated_at || null,
    matrix_updated_at: matrixStand?.updated_at || null
};
    const stamm =
        findeStammdaten(name);

    const wochentag =
        [
            "Sonntag",
            "Montag",
            "Dienstag",
            "Mittwoch",
            "Donnerstag",
            "Freitag",
            "Samstag"
        ][new Date(datum).getDay()];

    if (!plan[k]) {

        const eintrag =
            wochenmatrix.find(
                w =>
                    w.fahrer === name &&
                    w.wochentag === wochentag
            );

        plan[k] = {
            art: "Dienst",
            dienst: eintrag?.dienst || "",
            fahrzeug: eintrag?.fahrzeug || ""
        };
    }

    document.getElementById("dienstInput").value =
        plan[k].dienst || "";

    document.getElementById("fahrzeugInput").value =
        plan[k].fahrzeug || "";

document.getElementById(
    "artInput"
).value =
    plan[k].art || "Dienst";

artGeaendert();
    document.getElementById(
        "modalOverlay"
    ).style.display = "flex";
}

async function schliessenModal() {
    if (sperrIntervall !== null) {
        clearInterval(sperrIntervall);
        sperrIntervall = null;
    }
    document.getElementById(
        "modalOverlay"
    ).style.display = "none";

    if (aktuellerFahrer && aktuellesDatum) {

        const { error } = await supabaseClient.rpc(
            "dpl_zelle_freigeben",
            {
                p_fahrer: aktuellerFahrer,
                p_datum: aktuellesDatum
            }
        );

        if (error) {
            console.error(
                "Fehler beim Freigeben der Zelle:",
                error
            );
        }
    }
    urspruenglicherPlanStand = null;
}

function artGeaendert() {

    const art =
        document.getElementById(
            "artInput"
        ).value;

    const block =
        document.getElementById(
            "dienstBlock"
        );

    if (
        art === "Frei"
    ) {

        block.style.display =
            "none";

    } else {

        block.style.display =
            "block";

    }

}
function zellenInfoZaehlen() {
    const text =
        document.getElementById("zellenInfoText").value;

    document.getElementById("zellenInfoZaehler")
        .textContent = text.length + " / 500";
}
async function zellenInfoOeffnen() {
    document.getElementById("zellenKontextmenue")
        .style.display = "none";

    const fahrer = aktuellerFahrer;
    const datum = aktuellesDatum;

    const { data, error } = await supabaseClient
        .from("DPL_Zelleninfo")
        .select("info")
        .eq("fahrer", fahrer)
        .eq("datum", datum)
        .maybeSingle();

    if (error) {
        console.error(error);
        zeigeMeldung("❌ Zellinformation konnte nicht geladen werden");
        return;
    }

    document.getElementById("zellenInfoTitel")
        .textContent = fahrer + " | " + datum;

    document.getElementById("zellenInfoText")
        .value = data?.info || "";

    zellenInfoZaehlen();

    document.getElementById("zellenInfoOverlay")
        .style.display = "flex";
}
function zellenInfoSchliessen() {
    document.getElementById("zellenInfoOverlay")
        .style.display = "none";
}
async function zellenInfoSpeichern() {
    const fahrer = aktuellerFahrer;
    const datum = aktuellesDatum;

    const info = document
        .getElementById("zellenInfoText")
        .value.trim();

    if (info.length > 500) {
        zeigeMeldung("⚠️ Maximal 500 Zeichen erlaubt");
        return;
    }
document.getElementById("zellenInfoOverlay")
    .style.display = "none";
    zellenInfoBestaetigungOffen = true;
 bestaetigeDplAenderung(
    fahrer,
    datum,
    "Bisherige Zellinformation",
    "Zellinformation speichern (" + info.length + " Zeichen)",
  async function () {
      zellenInfoBestaetigungOffen = false;
    try {
        const { error } = await supabaseClient
            .from("DPL_Zelleninfo")
            .upsert(
                {
                    fahrer: fahrer,
                    datum: datum,
                    info: info,
                    updated_at: new Date().toISOString()
                },
                {
                    onConflict: "fahrer,datum"
                }
            );

        if (error) throw error;
await ladeZellenInformationen();
ladePlan();
        zellenInfoSchliessen();

        zeigeMeldung("✅ Zellinformation gespeichert");

  } catch (error) {
    console.error(error);

    document.getElementById("zellenInfoOverlay")
        .style.display = "flex";

    zeigeMeldung(
        "❌ Zellinformation konnte nicht gespeichert werden"
    );
}

}
);
}

function zellenKontextmenueOeffnen(event, fahrer, datum) {
    event.preventDefault();
    event.stopPropagation();
// Alte Zusatzdienst-Auswahlliste entfernen
const alteZusatzListe =
    document.getElementById("zusatzdienstAuswahl");

if (alteZusatzListe) {
    alteZusatzListe.remove();
}
    aktuellerFahrer = fahrer;
    aktuellesDatum = datum;
const teilung = aktiveDienstteilungen.find(t =>
    t.datum === datum &&
    t.status === "Aktiv" &&
    (t.fahrer1 === fahrer || t.fahrer2 === fahrer)
);

const teilungButton =
    document.getElementById("kontextTeilungAufheben");

teilungButton.style.display =
    teilung ? "block" : "none";
    const hatZusatzdienst = aktiveZusatzdienste.some(z =>
    z.fahrer === fahrer &&
    z.datum === datum &&
    z.status === "Aktiv"
);

const zusatzButton =
    document.getElementById("kontextZusatzdienstEntfernen");

if (zusatzButton) {
    zusatzButton.style.display =
        hatZusatzdienst ? "block" : "none";
}
    const menue = document.getElementById("zellenKontextmenue");

    menue.style.left = Math.min(
        event.clientX,
        window.innerWidth - 220
    ) + "px";

    menue.style.top = Math.min(
        event.clientY,
        window.innerHeight - 60
    ) + "px";

    menue.style.display = "block";
}
function kontextZusatzdienstAuswaehlen() {
    const zusatzdienste = aktiveZusatzdienste.filter(z =>
        z.fahrer === aktuellerFahrer &&
        z.datum === aktuellesDatum &&
        z.status === "Aktiv"
    );

    if (zusatzdienste.length === 0) {
        zeigeMeldung("❌ Kein aktiver Zusatzdienst vorhanden");
        return;
    }
async function kontextZusatzdienstAufheben(zusatz) {
    if (!zusatz || zusatz.status !== "Aktiv") {
        zeigeMeldung("❌ Kein aktiver Zusatzdienst ausgewählt");
        return;
    }

    const { data, error } = await supabaseClient.rpc(
        "dpl_zelle_sperren",
        {
            p_fahrer: zusatz.fahrer,
            p_datum: zusatz.datum
        }
    );

    if (error || data !== true) {
        zeigeMeldung("🔒 Fahrerzelle ist bereits gesperrt");
        return;
    }
zusatzdienstAufhebenSperre = {
    fahrer: zusatz.fahrer,
    datum: zusatz.datum
};
    bestaetigeDplAenderung(
    zusatz.fahrer,
    zusatz.datum,
    "➕ Zusatzdienst: " + zusatz.dienst,
    "Zusatzdienst aufheben: " + zusatz.dienst +
        "<br>Dienst wird wieder offen",
    async function () {
        try {
            const { error } = await supabaseClient.rpc(
                "dpl_zusatzdienst_aufheben",
                {
                    p_zusatzdienst_id: zusatz.id
                }
            );

            if (error) throw error;

            await ladePlanung();
            await ladeGespeicherteOffeneDienste();
            await ladeAktiveZusatzdienste();

            ladePlan();
            offeneDiensteAnzeigen();

            zeigeMeldung("✅ Zusatzdienst aufgehoben");

        } catch (error) {
            console.error(error);
            zeigeMeldung("❌ Zusatzdienst konnte nicht aufgehoben werden");

    } finally {
    try {
        const { error: freigabeFehler } =
            await supabaseClient.rpc(
                "dpl_zelle_freigeben",
                {
                    p_fahrer: zusatz.fahrer,
                    p_datum: zusatz.datum
                }
            );

        if (freigabeFehler) {
            console.error(
                "Zusatzdienst-Sperre konnte nicht freigegeben werden:",
                freigabeFehler
            );
        }
    } finally {
        zusatzdienstAufhebenSperre = null;
    }
        }   
    }
);
}
    const menue = document.getElementById("zellenKontextmenue");

    const alteListe =
    document.getElementById("zusatzdienstAuswahl");

if (alteListe) {
    alteListe.remove();
}

const liste = document.createElement("div");
liste.id = "zusatzdienstAuswahl";

liste.style.borderTop = "1px solid #ccc";
liste.style.marginTop = "6px";
liste.style.paddingTop = "6px";

menue.appendChild(liste);

    zusatzdienste.forEach(z => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "🗑️ " + z.dienst;
        button.style.display = "block";

  button.onclick = function () {
    menue.style.display = "none";
    kontextZusatzdienstAufheben(z);
};
     liste.appendChild(button);
    });
}
async function kontextEintragEntfernen() {
    document.getElementById("zellenKontextmenue")
        .style.display = "none";

    const { data, error } = await supabaseClient.rpc(
        "dpl_zelle_sperren",
        {
            p_fahrer: aktuellerFahrer,
            p_datum: aktuellesDatum
        }
    );

    if (error || data !== true) {
        zeigeMeldung("🔒 Diese Zelle wird bereits bearbeitet");
        return;
    }
kontextEntfernenAktiv = true;
    entferneEintrag();
}
document.addEventListener("click", function (event) {
    const menue = document.getElementById("zellenKontextmenue");

    if (menue && !menue.contains(event.target)) {
        menue.style.display = "none";
    }
});
function entferneEintrag() {

    const key = getKey(
        aktuellerFahrer,
        aktuellesDatum
    );

    const eintrag = plan[key];

    const istFrei = eintrag?.art === "Frei";

    zeigeKonflikt(
        istFrei ? "Frei entfernen" : "Eintrag entfernen",
        istFrei
            ? "Frei entfernen und vorherigen Dienst wiederherstellen?"
            : "Eintrag wirklich entfernen?",
        "Entfernen",

        async function () {
            try {
const { data: hatSperre, error: sperrFehler } =
    await supabaseClient.rpc("dpl_hat_sperre", {
        p_fahrer: aktuellerFahrer,
        p_datum: aktuellesDatum
    });

if (sperrFehler || hatSperre !== true) {
    console.error("Sperrprüfung:", sperrFehler);

    zeigeMeldung(
        "🔒 Entfernen nicht möglich: Bearbeitungssperre fehlt"
    );

    return;
}
            if (istFrei && eintrag.dienst) {

                const { error } =
                    await supabaseClient
                        .from("Planung")
                        .update({
                            art: "Dienst"
                        })
                        .eq("fahrer", aktuellerFahrer)
                        .eq("datum", aktuellesDatum);

                if (error) {
                    console.log(error);
                    zeigeMeldung("❌ Fehler beim Wiederherstellen");
                    return;
                }

            } else {

const daten = {
    fahrer: aktuellerFahrer,
    datum: aktuellesDatum,
    art: "Leer",
    dienst: eintrag?.dienst || "",
    fahrzeug: ""
};

let ergebnis;

if (eintrag?.id) {

    ergebnis = await supabaseClient
        .from("Planung")
        .update(daten)
        .eq("id", eintrag.id);

} else {

    ergebnis = await supabaseClient
        .from("Planung")
        .insert([daten]);

}

const error = ergebnis.error;

                if (error) {
                    console.log(error);
                    zeigeMeldung("❌ Fehler beim Entfernen");
                    return;
                }

            }

            await ladePlanung();
            await ladeFehlzeiten();

            ladePlan();
            schliessenModal();

            zeigeMeldung(
                istFrei && eintrag?.dienst
                    ? "✅ Dienst wiederhergestellt"
                    : "✅ Eintrag entfernt"
            );

            } finally {
                if (kontextEntfernenAktiv) {
                    kontextEntfernenAktiv = false;

                    const { error } = await supabaseClient.rpc(
                        "dpl_zelle_freigeben",
                        {
                            p_fahrer: aktuellerFahrer,
                            p_datum: aktuellesDatum
                        }
                    );

                    if (error) {
                        console.error(
                            "Sperre konnte nicht freigegeben werden:",
                            error
                        );
                    }
                }
            }
        }
    );
}
async function kontextDienstteilungAufheben() {
    document.getElementById("zellenKontextmenue")
        .style.display = "none";

    const teilung = aktiveDienstteilungen.find(t =>
        t.datum === aktuellesDatum &&
        t.status === "Aktiv" &&
        (
            t.fahrer1 === aktuellerFahrer ||
            t.fahrer2 === aktuellerFahrer
        )
    );

    if (!teilung) {
        zeigeMeldung("❌ Keine aktive Dienstteilung gefunden");
        return;
    }

   const sperrenErfolgreich = await teilungSperrenSetzen(
    teilung.fahrer1,
    teilung.fahrer2,
    teilung.datum
);

if (!sperrenErfolgreich) {
    return;
}

 bestaetigeDplAenderung(
    teilung.fahrer1 + " / " + teilung.fahrer2,
    teilung.datum,
    "✂️ Geteilter Dienst: " + teilung.dienst,
    "Teilung aufheben: " + teilung.dienst +
        "<br>Vollständiger Dienst wird wieder offen",
    async function () {
        try {
            const { error } = await supabaseClient.rpc(
                "dpl_dienstteilung_aufheben",
                {
                    p_teilung_id: teilung.id
                }
            );

            if (error) throw error;

            await ladePlanung();
            await ladeGespeicherteOffeneDienste();
            await ladeAktiveDienstteilungen();

            ladePlan();
            offeneDiensteAnzeigen();
            zeigeMeldung("✅ Dienstteilung aufgehoben");

        } catch (error) {
            console.error(error);
            zeigeMeldung("❌ Dienstteilung konnte nicht aufgehoben werden");

        } finally {
            await teilungSperrenFreigeben();
        }
    }
);
}
async function pruefePlanStand() {

    if (!urspruenglicherPlanStand) {
        return false;
    }

    const { data, error } = await supabaseClient
        .from("Planung")
        .select("id, updated_at")
        .eq("fahrer", aktuellerFahrer)
        .eq("datum", aktuellesDatum);

    if (error) {
        console.error(error);
        return false;
    }

    const eintrag = data?.find(
        e => e.id === urspruenglicherPlanStand.id
    );

    if (urspruenglicherPlanStand.id === null) {
        return data.length === 0;
    }

    if (!eintrag) {
        return false;
    }

    return eintrag.updated_at ===
        urspruenglicherPlanStand.updated_at;
}
async function speicherePlanEintrag(
    key,
    art,
    dienst,
    fahrzeug,
    alterEintrag
) {
    const { data: hatSperre, error: sperrFehler } =
        await supabaseClient.rpc("dpl_hat_sperre", {
            p_fahrer: aktuellerFahrer,
            p_datum: aktuellesDatum
        });

    if (sperrFehler || hatSperre !== true) {
        console.error("Sperrprüfung:", sperrFehler);

        zeigeMeldung(
            "🔒 Speichern nicht möglich: Bearbeitungssperre fehlt"
        );

        return;
    }
    const planStandAktuell = await pruefePlanStand();

if (!planStandAktuell) {
    zeigeMeldung(
        "⚠️ Die Planung wurde zwischenzeitlich verändert. Bitte neu laden."
    );
    return;
}
    const daten = {
        fahrer: aktuellerFahrer,
        datum: aktuellesDatum,
        art: art,
        dienst: dienst || alterEintrag?.dienst || "",
        fahrzeug: fahrzeug || alterEintrag?.fahrzeug || ""
    };
if (
    art === "Dienst" &&
    dienst &&
    alterEintrag?.art === "Dienst" &&
    alterEintrag.dienst !== dienst
) {

    const { error } = await supabaseClient.rpc(
        "dpl_aenderung_speichern",
        {
            p_fahrer: aktuellerFahrer,
            p_datum: aktuellesDatum,
            p_neuer_dienst: dienst,
            p_fahrzeug: fahrzeug,
            p_plan_id: urspruenglicherPlanStand?.id || null,
            p_plan_updated_at:
                urspruenglicherPlanStand?.updated_at || null,
            p_matrix_updated_at:
                urspruenglicherPlanStand?.matrix_updated_at || null
        }
    );

    if (error) {
        console.error(error);
        zeigeMeldung("❌ Dienstwechsel konnte nicht gespeichert werden");
        return;
    }

    await ladePlanung();
    await ladeGespeicherteOffeneDienste();

    await schliessenModal();
    ladePlan();

    zeigeMeldung("✅ Dienstwechsel gespeichert");
    return;
}
    let ergebnis;

    if (alterEintrag?.id) {

        // Vorhandenen Datensatz aktualisieren
        ergebnis = await supabaseClient
            .from("Planung")
            .update(daten)
            .eq("id", alterEintrag.id)
        .select("id");

    } else {

        // Neuen Datensatz anlegen
        ergebnis = await supabaseClient
            .from("Planung")
            .insert([daten]);

    }
if (
    !ergebnis.error &&
    alterEintrag?.id &&
    (!ergebnis.data || ergebnis.data.length === 0)
) {
    zeigeMeldung(
        "❌ Kein Planungseintrag aktualisiert"
    );
    return;
}
    if (ergebnis.error) {

        console.log(ergebnis.error);

        zeigeMeldung(
            "❌ Fehler beim Speichern"
        );

        return;
    }

    // Aktuelle Planung aus Supabase neu laden
    await ladePlanung();

    schliessenModal();

    ladePlan();

    zeigeMeldung(
        "✅ Dienst gespeichert"
    );
}
async function speichernZelle() {

    const art =
        document.getElementById("artInput").value;

    const dienst =
        document.getElementById("dienstInput").value;

    const fahrzeug =
        document.getElementById("fahrzeugInput").value;

    const key =
        getKey(aktuellerFahrer, aktuellesDatum);

    const alterEintrag = plan[key];

   const alterWert =
    alterEintrag?.art === "Dienst"
        ? "Dienst: " + (alterEintrag.dienst || "") +
          " | Fahrzeug: " + (alterEintrag.fahrzeug || "")
        : (alterEintrag?.art || "Leer");

const neuerWert =
    art === "Dienst"
        ? "Dienst: " + dienst +
          " | Fahrzeug: " + fahrzeug
        : art;

    if (alterWert === neuerWert) {
        zeigeMeldung("Keine Änderung vorhanden");
        return;
    }

    const speichern = async function () {

        await speicherePlanEintrag(
            key,
            art,
            dienst,
            fahrzeug,
            alterEintrag
        );

    };

    const bestaetigen = function () {

        bestaetigeDplAenderung(
            aktuellerFahrer,
            aktuellesDatum,
            alterWert,
            neuerWert,
            speichern
        );

    };

    if (art === "Dienst" && dienst) {

        const konflikt = findeDienstKonflikt(
            dienst,
            aktuellesDatum,
            aktuellerFahrer
        );

        if (konflikt) {

            zeigeKonflikt(
                "Dienst bereits verplant",
                "Dieser Dienst ist bereits bei " +
                konflikt +
                " eingeteilt.",
                "Trotzdem fortfahren",
                bestaetigen
            );

            return;
        }
    }

    bestaetigen();
}
/* ==========================
   OFFENE DIENSTE
========================== */
let gespeicherteOffeneDienste = [];
let aktiveDienstteilungen = [];
let aktiveZusatzdienste = [];
let zellenInformationen = [];

async function ladeZellenInformationen() {
    const { data, error } = await supabaseClient
        .from("DPL_Zelleninfo")
        .select("fahrer, datum, info");

    if (error) {
        console.error(
            "Fehler beim Laden der Zellinformationen:",
            error
        );
        return;
    }

    zellenInformationen = data || [];
}
async function ladeAktiveZusatzdienste() {
    const { data, error } = await supabaseClient
        .from("DPL_Zusatzdienste")
        .select("*")
        .eq("status", "Aktiv");

    if (error) {
        console.error(
            "Fehler beim Laden der Zusatzdienste:",
            error
        );
        return;
    }

    aktiveZusatzdienste = data || [];
}
async function ladeAktiveDienstteilungen() {

    const { data, error } = await supabaseClient
        .from("Dienstteilungen")
        .select("*")
        .eq("status", "Aktiv");

    if (error) {
        console.error(
            "Fehler beim Laden der Dienstteilungen:",
            error
        );
        return;
    }

    aktiveDienstteilungen = data || [];
}
async function ladeGespeicherteOffeneDienste() {

    const { data, error } =
        await supabaseClient
            .from("Offene_Dienste")
            .select("datum, dienst");

    if (error) {
        console.log(error);

        zeigeMeldung(
            "Fehler beim Laden offener Dienste"
        );

        return;
    }

    gespeicherteOffeneDienste = data || [];

}
function offeneDiensteErmitteln() {

    const liste = [];

    for (const key in plan) {

        const eintrag = plan[key];

        const fahrerName =
            key.split("_")[0];

        const datum =
            key.split("_")[1];

        const datumObj =
            new Date(datum);

        const wochentag =
            [
                "Sonntag",
                "Montag",
                "Dienstag",
                "Mittwoch",
                "Donnerstag",
                "Freitag",
                "Samstag"
            ][datumObj.getDay()];

        const wmEintrag =
            wochenmatrix.find(
                w =>
                    w.fahrer === fahrerName &&
                    w.wochentag === wochentag
            );

        let dienstName =
            eintrag?.dienst;

        if (!dienstName) {

            dienstName =
                wmEintrag?.dienst || "";

        }

if (
    istAbwesenheit(eintrag.art) ||
    eintrag.art === "Leer"
) {

    if (
        wmEintrag?.dienst &&
        !istDienstVerplant(
            wmEintrag.dienst,
            datum
        )
    ) {

        liste.push({
            datum: datum,
            dienst: wmEintrag.dienst
        });

    }

    if (
        eintrag.dienst &&
        eintrag.dienst !== wmEintrag?.dienst &&
        !istDienstVerplant(
            eintrag.dienst,
            datum
        )
    ) {

        liste.push({
            datum: datum,
            dienst: eintrag.dienst
        });

    }

}
    else if (
    eintrag.art === "Dienst" &&
    wmEintrag?.dienst &&
    wmEintrag.dienst !== eintrag.dienst &&
    !istDienstVerplant(
        wmEintrag.dienst,
        datum
    )
)      
     {

            liste.push({
                datum: datum,
                dienst: wmEintrag.dienst
            });

        }

    }
fehlzeiten.forEach(fehlzeit => {
    let datum = new Date(`${fehlzeit.von}T00:00:00`);
    const bis = new Date(`${fehlzeit.bis}T00:00:00`);

    while (datum <= bis) {
        const datumText =
            datum.getFullYear() +
            "-" +
            String(datum.getMonth() + 1).padStart(2, "0") +
            "-" +
            String(datum.getDate()).padStart(2, "0");

        const planEintrag =
            plan[getKey(fehlzeit.fahrer, datumText)];

        const wochentag = [
            "Sonntag",
            "Montag",
            "Dienstag",
            "Mittwoch",
            "Donnerstag",
            "Freitag",
            "Samstag"
        ][datum.getDay()];

        const wochenEintrag =
            wochenmatrix.find(
                eintrag =>
                    eintrag.fahrer === fehlzeit.fahrer &&
                    eintrag.wochentag === wochentag
            );

        const betroffeneDienste = [
            planEintrag?.art === "Dienst"
                ? planEintrag.dienst
                : "",
            wochenEintrag?.dienst || ""
        ];

        betroffeneDienste.forEach(dienst => {
            if (
                dienst &&
                !istDienstVerplant(dienst, datumText)
            ) {
                liste.push({
                    datum: datumText,
                    dienst: dienst
                });
            }
        });

        datum.setDate(datum.getDate() + 1);
    }
});
    // Gespeicherte offene Dienste ergänzen
gespeicherteOffeneDienste.forEach(eintrag => {

    if (
        eintrag.dienst &&
        !istDienstVerplant(
            eintrag.dienst,
            eintrag.datum
        )
    ) {

        liste.push({
            datum: eintrag.datum,
            dienst: eintrag.dienst
        });

    }

});
const eindeutig = [];

liste.forEach(eintrag => {

    const vorhanden =
        eindeutig.find(
            e =>
                e.datum === eintrag.datum &&
                e.dienst === eintrag.dienst
        );

    if (!vorhanden) {

        eindeutig.push(
            eintrag
        );

    }

});


return eindeutig;

}


function offeneDiensteAnzeigen() {

    const container =
        document.getElementById("offeneDienste");

    if (!container) return;

    container.innerHTML = "";

    const liste = offeneDiensteErmitteln();

    liste.forEach(eintrag => {

        const element =
            document.createElement("div");

        element.className = "offen";

        element.draggable = true;

        const datumObj =
            new Date(eintrag.datum + "T00:00:00");

        const datumText =
            datumObj.toLocaleDateString("de-DE");

        const datumAnzeige =
            document.createElement("div");

        datumAnzeige.textContent = datumText;

        const dienstAnzeige =
            document.createElement("div");

        dienstAnzeige.textContent = eintrag.dienst;

        element.appendChild(datumAnzeige);
        element.appendChild(dienstAnzeige);

        element.addEventListener("dragstart", function(event) {

            event.dataTransfer.setData(
                "text/plain",
                JSON.stringify({
                    datum: eintrag.datum,
                    dienst: eintrag.dienst
                })
            );

            event.dataTransfer.effectAllowed = "move";

        });

        container.appendChild(element);

    });

}
let dragDropDaten = null;
async function dienstAblegen(event, fahrer, datum) {

    event.preventDefault();
    event.stopPropagation();
if (
    document.getElementById("modalOverlay").style.display === "flex"
) {
    zeigeMeldung(
        "⚠️ Bitte zuerst die geöffnete Zellenbearbeitung schließen"
    );
    return;
}
    if (
    document.getElementById("dragDropOverlay").style.display === "flex"
) {
    zeigeMeldung(
        "⚠️ Bitte zuerst die aktuelle Dienstzuweisung abschließen"
    );
    return;
}
    const datenText =
        event.dataTransfer.getData("text/plain");

    if (!datenText) return;

    let daten;

    try {
        daten = JSON.parse(datenText);
    } catch (error) {
        zeigeMeldung("Ungültige Dienstdaten");
        return;
    }

    if (!daten.dienst || !daten.datum) {
        return;
    }

    if (daten.datum !== datum) {
        zeigeMeldung(
            "Dienst gehört zu einem anderen Datum"
        );
        return;
    }
const key = getKey(fahrer, datum);

const planEintrag = plan[key];

const wochentag = [
    "Sonntag",
    "Montag",
    "Dienstag",
    "Mittwoch",
    "Donnerstag",
    "Freitag",
    "Samstag"
][new Date(datum + "T00:00:00").getDay()];

const matrixEintrag = wochenmatrix.find(
    w =>
        w.fahrer === fahrer &&
        w.wochentag === wochentag
);
const aktuelleFehlzeit =
    findeFehlzeit(fahrer, datum);

const istFrei =
    planEintrag?.art === "Frei";

const istAbwesend =
    aktuelleFehlzeit !== null &&
    aktuelleFehlzeit !== undefined;
let bestehenderDienst = "";

if (planEintrag) {

    if (planEintrag.art === "Dienst") {
        bestehenderDienst = planEintrag.dienst || "";
    }

} else {

    bestehenderDienst = matrixEintrag?.dienst || "";

}
console.log("Bestehender Dienst:", bestehenderDienst);
  if (istAbwesend && !istFrei) {

    const { data: sperreErhalten, error: sperrFehler } =
        await supabaseClient.rpc("dpl_zelle_sperren", {
            p_fahrer: fahrer,
            p_datum: datum
        });

    if (sperrFehler || sperreErhalten !== true) {
        zeigeMeldung(
            "🔒 Diese Zelle wird bereits bearbeitet"
        );
        return;
    }
           dragDropDaten = {
        fahrer: fahrer,
        datum: datum,
        dienst: daten.dienst,
        fehlzeit_id: aktuelleFehlzeit?.id || null,
        plan_id: planEintrag?.id || null,
        plan_updated_at: planEintrag?.updated_at || null,
        matrix_updated_at: matrixEintrag?.updated_at || null
    };

    starteSperrVerlaengerung(fahrer, datum);

    zeigeKonflikt(
        "Bestehende Einteilung",
        "Der Fahrer hat bereits " +
        (istAbwesend ? aktuelleFehlzeit.art : "Frei") +
        ". Möchtest du die Zuweisung prüfen?",
        "Weiter",
        function () {
            zeigeMeldung(
                "Zuweisung bei Frei oder Abwesenheit wird vorbereitet"
            );
        }
    );

    return;
}  
 if (bestehenderDienst && !istFrei) {
const { data: sperreErhalten, error: sperrFehler } =
    await supabaseClient.rpc("dpl_zelle_sperren", {
        p_fahrer: fahrer,
        p_datum: datum
    });

if (sperrFehler || sperreErhalten !== true) {
    console.error("Drag & Drop Sperrprüfung:", sperrFehler);

    zeigeMeldung(
        "🔒 Diese Zelle wird bereits bearbeitet"
    );

    return;
}
     starteSperrVerlaengerung(fahrer, datum);
dragDropDaten = {
    fahrer: fahrer,
    datum: datum,
    dienst: daten.dienst,
    bisherigerDienst: bestehenderDienst,
    plan_id: planEintrag?.id || null,
    plan_updated_at: planEintrag?.updated_at || null,
    matrix_updated_at: matrixEintrag?.updated_at || null
};


const bisherigesFahrzeug =
    plan[key]?.fahrzeug ||
    matrixEintrag?.fahrzeug ||
    "";

ladeDragDropFahrzeuge(bisherigesFahrzeug);

document.getElementById("dragDropFahrzeugBereich")
    .style.display = "block";
    document.getElementById("dragDropInfo").textContent =
        "Fahrer: " + fahrer +
        " | Bisher: " + bestehenderDienst +
        " | Neu: " + daten.dienst;

    document.getElementById("dragDropOverlay")
        .style.display = "flex";

    return;
}

const { data: sperreLeer, error: fehlerLeer } =
    await supabaseClient.rpc("dpl_zelle_sperren", {
        p_fahrer: fahrer,
        p_datum: datum
    });

if (fehlerLeer || sperreLeer !== true) {
    console.error("Sperrprüfung:", fehlerLeer);

    zeigeMeldung(
        "🔒 Diese Zelle wird bereits bearbeitet"
    );

    return;
}
    dragDropDaten = {
    fahrer: fahrer,
    datum: datum,
    dienst: daten.dienst
};

starteSperrVerlaengerung(fahrer, datum);
    const leerZellenDaten = {
    fahrer: fahrer,
    datum: datum,
    dienst: daten.dienst,
    plan_id: planEintrag?.id || null,
    plan_updated_at: planEintrag?.updated_at || null,
    matrix_updated_at: matrixEintrag?.updated_at || null
};
bestaetigeDplAenderung(
    fahrer,
    datum,
    istFrei ? "Frei" : "Leer",
    "Dienst: " + daten.dienst + " | Fahrzeug: -",
    async function () {

        try {
            const { error } = await supabaseClient.rpc(
                "dpl_aenderung_speichern",
                {
                    p_fahrer: leerZellenDaten.fahrer,
                    p_datum: leerZellenDaten.datum,
                    p_neuer_dienst: leerZellenDaten.dienst,
                    p_fahrzeug: "",
                    p_plan_id: leerZellenDaten.plan_id,
                    p_plan_updated_at: leerZellenDaten.plan_updated_at,
                    p_matrix_updated_at: leerZellenDaten.matrix_updated_at
                }
            );

            if (error) {
                console.error(error);
                zeigeMeldung("❌ Dienst konnte nicht zugewiesen werden");
                return;
            }

            await ladePlanung();
            await ladeGespeicherteOffeneDienste();
            await ladeAktiveDienstteilungen();
            ladePlan();

            zeigeMeldung("✅ Dienst zugewiesen");

        } catch (error) {
            console.error(error);
            zeigeMeldung("❌ Fehler bei der Dienstzuweisung");

        } finally {
            if (sperrIntervall !== null) {
                clearInterval(sperrIntervall);
                sperrIntervall = null;
            }

            await supabaseClient.rpc(
                "dpl_zelle_freigeben",
                {
                    p_fahrer: fahrer,
                    p_datum: datum
                }
            );

            dragDropDaten = null;
        }
    }
);
}

async function dragDropAbbrechen() {
if (sperrIntervall !== null) {
    clearInterval(sperrIntervall);
    sperrIntervall = null;
}
    document.getElementById("dragDropOverlay")
        .style.display = "none";

    if (dragDropDaten) {

        const { error } = await supabaseClient.rpc(
            "dpl_zelle_freigeben",
            {
                p_fahrer: dragDropDaten.fahrer,
                p_datum: dragDropDaten.datum
            }
        );

        if (error) {
            console.error(
                "Drag & Drop Sperre konnte nicht freigegeben werden:",
                error
            );
        }
    }

    dragDropDaten = null;
}
async function dragDropErsetzen() {
    if (!dragDropDaten) {
        return;
    }

    const daten = { ...dragDropDaten };

    const neuesFahrzeug =
        document.getElementById("dragDropFahrzeug").value;

    // Drag-&-Drop-Fenster ausblenden
    document.getElementById("dragDropOverlay")
        .style.display = "none";

    // Sicherheitsabfrage anzeigen
    bestaetigeDplAenderung(
        daten.fahrer,
        daten.datum,
        "Dienst: " + (daten.bisherigerDienst || "Leer"),
        "Dienst: " + daten.dienst +
            " | Fahrzeug: " + (neuesFahrzeug || "-"),

        async function () {
            try {
                const { error } = await supabaseClient.rpc(
                    "dpl_aenderung_speichern",
                    {
                        p_fahrer: daten.fahrer,
                        p_datum: daten.datum,
                        p_neuer_dienst: daten.dienst,
                        p_fahrzeug: neuesFahrzeug,
                        p_plan_id: daten.plan_id,
                        p_plan_updated_at: daten.plan_updated_at,
                        p_matrix_updated_at: daten.matrix_updated_at
                    }
                );

                if (error) {
                    throw error;
                }

                await ladePlanung();
                await ladeGespeicherteOffeneDienste();
                await ladeAktiveDienstteilungen();
                await ladeAktiveZusatzdienste();

                ladePlan();
                offeneDiensteAnzeigen();

                zeigeMeldung("✅ Dienstwechsel gespeichert");

            } catch (error) {
                console.error(error);

                zeigeMeldung(
                    "❌ Dienstwechsel konnte nicht gespeichert werden"
                );

            } finally {
                await dragDropAbbrechen();
            }
        }
    );
}
async function dragDropZusaetzlich() {
    if (!dragDropDaten) {
        zeigeMeldung("❌ Kein Dienst ausgewählt");
        return;
    }

    const daten = { ...dragDropDaten };

    const fahrzeug =
        document.getElementById("dragDropFahrzeug").value;
document.getElementById("dragDropOverlay")
    .style.display = "none";
    bestaetigeDplAenderung(
        daten.fahrer,
        daten.datum,
        "Bestehender Dienst bleibt erhalten",
        "Zusätzlicher Dienst: " + daten.dienst,
        async function () {
            try {
                const { error } = await supabaseClient.rpc(
                    "dpl_zusatzdienst_speichern",
                    {
                        p_fahrer: daten.fahrer,
                        p_datum: daten.datum,
                        p_dienst: daten.dienst,
                        p_fahrzeug: fahrzeug
                    }
                );

           if (error) throw error;

await ladePlanung();
await ladeGespeicherteOffeneDienste();
await ladeAktiveDienstteilungen();
await ladeAktiveZusatzdienste();
ladePlan();
offeneDiensteAnzeigen();

zeigeMeldung("✅ Zusatzdienst gespeichert");   

            } catch (error) {
                console.error(error);
                zeigeMeldung(
                    "❌ Zusatzdienst konnte nicht gespeichert werden"
                );

            } finally {
                await dragDropAbbrechen();
            }
        }
    );
}
async function dragDropTeilen() {
    if (!dragDropDaten) {
        zeigeMeldung("Kein Dienst ausgewählt");
        return;
    }
if (sperrIntervall !== null) {
    clearInterval(sperrIntervall);
    sperrIntervall = null;
}
    document.getElementById("teilungDatum").value =
        dragDropDaten.datum;
teilungSperren = [{
    fahrer: dragDropDaten.fahrer,
    datum: dragDropDaten.datum
}];

starteTeilungSperrVerlaengerung();
    dienstteilungOeffnen();

    document.getElementById("dragDropOverlay")
        .style.display = "none";
}
/* ==========================
   MATRIX
========================== */
function getKW(datum) {

    const d =
        new Date(datum);

    d.setHours(0, 0, 0, 0);

    d.setDate(
        d.getDate() +
        4 -
        (d.getDay() || 7)
    );

    const jahrStart =
        new Date(
            d.getFullYear(),
            0,
            1
        );

    return Math.ceil(
        (
            (
                (d - jahrStart) /
                86400000
            ) + 1
        ) / 7
    );

}
function ladePlan() {

    const von =
    new Date(
        document.getElementById("von").value + "T00:00:00"
    );

const bis =
    new Date(
        document.getElementById("bis").value + "T23:59:59"
    );

if (isNaN(von) || isNaN(bis))
        return;

    const tage = [];

    const d =
        new Date(von);

    while (d <= bis) {

        tage.push(
            new Date(d)
        );

        d.setDate(
            d.getDate() + 1
        );
    }

    const thead =
        document.getElementById("thead");

    const tbody =
        document.getElementById("tbody");

    thead.innerHTML = "";
    tbody.innerHTML = "";

    let header =
        "<tr><th class='fahrerkopf'>Fahrer</th>";
    
let kwHeader =
    "<tr><th></th>";
    for (let i = 0; i < tage.length; i++) {

        const tag =
            tage[i];
        if (tag.getDay() === 1) {

    const kw =
        getKW(tag);

    kwHeader +=
        "<th colspan='7'>KW " +
        kw +
        "</th>";

}

        const wd =
            tag.toLocaleDateString(
                "de-DE",
                { weekday: "short" }
            );

        let headerKlasse = "";

        if (tag.getDay() === 6) {
            headerKlasse = "samstag";
        }

        if (tag.getDay() === 0) {
            headerKlasse = "sonntag";
        }


header +=
    "<th class='" +
    headerKlasse +
    "'>" +
 
    wd +
"<br>" +
String(tag.getDate()).padStart(2, "0") +
"." +
String(tag.getMonth() + 1).padStart(2, "0") +
"</th>";
    }

    header += "</tr>";

  kwHeader += "</tr>";

thead.innerHTML =
    kwHeader +
    header;
let letzterStandort = "";

    fahrerStammdaten.length;

    for (let f = 0; f < fahrerStammdaten.length; f++) {
        const fahrer =
            fahrerStammdaten[f];
const standortFilter =
    document.getElementById(
        "standortFilter"
    ).value;

if (
    standortFilter !==
        "Alle"
    &&
    fahrer.standort !==
        standortFilter
) {

    continue;

}
        let standortZeile = "";

if (
    fahrer.standort !==
    letzterStandort
) {

    letzterStandort =
        fahrer.standort;

    standortZeile =

        "<tr class='standortZeile'>" +

        "<td colspan='" +
        (tage.length + 1) +
        "'>" +

        "📍 " +
        fahrer.standort +

        "</td>" +

        "</tr>";

}
       let row =
           standortZeile +
    "<tr>" +
    "<td class='fahrer'>" +

    "<div class='fahrername'>" +
    fahrer.name +
    "</div>" +

    "<div class='fahrerchip'>" +
    fahrer.chip +
    "</div>" +

    "</td>";


        for (let t = 0; t < tage.length; t++) {

            const tag =
                tage[t];
const datum =
    tag.getFullYear() +
    "-" +
    String(tag.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(tag.getDate()).padStart(2, "0");
   

            let daten =
                plan[
                    getKey(
                        fahrer.name,
                        datum
                    )
                ];

          if (!daten) {

    const wochentag =
        [
            "Sonntag",
            "Montag",
            "Dienstag",
            "Mittwoch",
            "Donnerstag",
            "Freitag",
            "Samstag"
        ][tag.getDay()];

    const eintrag =
        wochenmatrix.find(
            w =>
                w.fahrer === fahrer.name &&
                w.wochentag === wochentag
        );

    daten = {
        art: "Dienst",
        dienst: eintrag?.dienst || "",
        fahrzeug: eintrag?.fahrzeug || ""
    };
}
      const planEintrag =
    plan[
        getKey(
            fahrer.name,
            datum
        )
    ];

const abwesenheit =
    findeFehlzeit(
        fahrer.name,
        datum
    );

if (abwesenheit) {

    daten = {
        art: abwesenheit.art,
        dienst: daten.dienst || "",
        fahrzeug: daten.fahrzeug || ""
    };

}
else if (planEintrag?.art === "Leer") {

    daten = {
        art: "",
        dienst: "",
        fahrzeug: ""
    };

}
else if (planEintrag?.art === "Frei") {

    daten = {
        art: "Frei",
        dienst: "",
        fahrzeug: ""
    };

}
            let text1 = "";
            let text2 = "";
            let klasse = "";

      if (
    daten.art &&
    daten.art !== "Dienst"
) {

    text1 =
        daten.art;

    klasse =
        "urlaub";

}
else {
     
    text1 = daten.dienst;
// Reservedienst in der Fahrerzelle kennzeichnen
const istReserve = dienste.some(d =>
    d.bezeichnung === daten.dienst &&
    d.status === "Reserve"
);

if (istReserve) {
    text1 =
        "<span style='font-size:11px; color:#b8860b;'>" +
        "🟡 Reserve" +
        "</span><br>" +
        text1;
}
    if (!daten.fahrzeug) {

        text2 = "";

    } else {

        const fahrzeug =
            fahrzeugStammdaten.find(
                f =>
                    String(
                        f.interne_ID
                    ) ===
                    String(
                        daten.fahrzeug
                    )
            );

    if (!fahrzeug) {

   text2 =
    "<span class='warnung'>" +
    "⚠ Werkstatt" +
    "</span>";

}
else if (

    fahrzeug.status ===
    "Werkstatt"

    &&

    fahrzeug.werkstatt_ab

    &&

    datum >=
    fahrzeug.werkstatt_ab

) {

   text2 =
    "<span class='warnung'>" +
    "⚠ Werkstatt - " +
       fahrzeug.kennzeichen + 
    "</span>";

}
else if (

    fahrzeug.status ===
    "Inaktiv"

    &&

    fahrzeug.inaktiv_ab

    &&

    datum >=
    fahrzeug.inaktiv_ab

) {

    text2 =
        "<span class='warnung'>" +
        "⚠ Inaktiv" +
        "</span>";

}
        else if (
            fahrzeug.status ===
            "Ausgeschieden"
        ) {

           text2 =
    "<span class='warnung'>" +
    "⚠ Ausgeschieden" +
    "</span>";


        }
 else {
    text2 =
        fahrzeug.kennzeichen +
        " | " +
        fahrzeug.interne_ID;
}

    }

}
const teilung = aktiveDienstteilungen.find(t =>
    t.datum === datum &&
    (t.fahrer1 === fahrer.name ||
     t.fahrer2 === fahrer.name)
);

if (teilung) {
    const istReserveTeilung = dienste.some(d =>
    d.bezeichnung === teilung.dienst &&
    d.status === "Reserve"
);

const reserveTeilungText = istReserveTeilung
    ? "🟡 Reserve | "
    : "";
    const geteilterDienst =
        "<div style='font-size:11px; font-weight:normal;'>" +
   "✂️ + " + reserveTeilungText + "Geteilter Dienst" +
        "</div>" +
        "<div style='font-size:12px;'>" +
        teilung.dienst +
        "</div>";

    if (text1 && text1 !== teilung.dienst) {
        text1 += "<br>" + geteilterDienst;
    } else {
        text1 = geteilterDienst;
    }
}
const zusatzdienste = aktiveZusatzdienste.filter(z =>
    z.fahrer === fahrer.name &&
    z.datum === datum &&
    z.status === "Aktiv"
);

zusatzdienste.forEach(z => {
    const istReserveZusatz = dienste.some(d =>
    d.bezeichnung === z.dienst &&
    d.status === "Reserve"
);

const reserveText = istReserveZusatz
    ? "🟡 Reserve | "
    : "";
    text1 +=
        "<div style='font-size:11px; margin-top:4px;'>" +
        "➕ " + reserveText + "Zusatzdienst" +
        "</div>" +
        "<div style='font-size:12px;'>" +
        z.dienst +
        "</div>";
});
          // Prüfen, ob die Fahrerzelle eine Information enthält
const hatZellenInfo = zellenInformationen.some(z =>
    z.fahrer === fahrer.name &&
    z.datum === datum &&
    z.info &&
    z.info.trim() !== ""
);

const infoSymbol = hatZellenInfo
    ? "<span style='color:red; font-size:14px; font-weight:bold;' title='Zellinformation vorhanden'>ⓘ</span>"
    : "";
 let tagesKlasse = "";

            if (tag.getDay() === 6) {
                tagesKlasse = "samstag";
            }

            if (tag.getDay() === 0) {
                tagesKlasse = "sonntag";
            }

          row +=
    "<td class='zelle " +
    klasse +
    " " +
    tagesKlasse +
    "' ondragover=\"event.preventDefault()\"" +
    " ondrop=\"dienstAblegen(event, '" +
    fahrer.name +
    "', '" +
    datum +
    "')\"" +
       " oncontextmenu=\"zellenKontextmenueOeffnen(event, '" +
fahrer.name +
"', '" +
datum +
"'); return false;\"" +       
    " onclick=\"zelleBearbeiten('" +
    fahrer.name +
    "','" +
    datum +
    "')\">" +

              "<div class='dienst' style='position:relative;'>" +
text1 +
(infoSymbol
    ? "<span style='position:absolute; top:0; right:2px;'>" +
      infoSymbol +
      "</span>"
    : "") +
"</div>" +

                "<div class='fahrzeug'>" +
                text2 +
                "</div>" +

                "</td>";
        }

        row += "</tr>";

        tbody.innerHTML += row;
    }

    offeneDiensteAnzeigen();
}

async function ladePlanung() {

    const { data, error } =
        await supabaseClient
            .from("Planung")
            .select("*")
            .order("id", {
                ascending: true
            });

    if (error) {
        console.log(error);
        return;
    }

    plan = {};

    data.forEach(eintrag => {

        const key = getKey(
            eintrag.fahrer,
            eintrag.datum
        );

plan[key] = {
    id: eintrag.id,
    art: eintrag.art,
    dienst: eintrag.dienst || "",
    fahrzeug: eintrag.fahrzeug || "",
    updated_at: eintrag.updated_at
};

    });

}
/* ==========================
   START
========================== */

async function initialisiereDienstplan() {

const heute = new Date();

const vonDatum =
    heute.getFullYear() +
    "-" +
    String(heute.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(heute.getDate()).padStart(2, "0");

document.getElementById("von").value =
    vonDatum;
const bis = new Date();
bis.setDate(bis.getDate() + 14);

const bisDatum =
    bis.getFullYear() +
    "-" +
    String(bis.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(bis.getDate()).padStart(2, "0");

document.getElementById("bis").value =
    bisDatum;
 await ladeAbwesenheitsarten();
await ladeDienste();
await ladeFahrzeuge();
await ladeWochenmatrix();
await ladePlanung();
  await ladeGespeicherteOffeneDienste(); 
    await ladeAktiveDienstteilungen();
await ladeAktiveZusatzdienste();   
    await ladeZellenInformationen();
await ladeFehlzeiten(); 
await ladeFahrer();
    fuelleStandorte();
await ladeAlleFahrer();
    
 ladePlan ();
    starteRealtime();
};
async function ladeWochenmatrix() {

    const { data, error } =
        await supabaseClient
            .from("Wochenmatrix")
            .select("*");

    if (error) {
        console.error(error);
        return;
    }

    wochenmatrix = data || [];
}

async function ladeFahrer() {

    const { data, error } =
        await supabaseClient
            .from("Fahrer_Stammdaten")
            .select("*")
            .eq("status", "Aktiv")
            .order("sortierung", {
                ascending: true,
                nullsFirst: false
            });

    if (error) {
        console.log(error);
        return;
    }


    
fahrerStammdaten = data.map(
    fahrer => ({

        name:
            fahrer.vorname +
            " " +
            fahrer.familienname,

        vorname:
            fahrer.vorname,

        familienname:
            fahrer.familienname,

        chip:
            fahrer.chip,
        
        telefon_privat:
            fahrer.telefon_privat,

        telefon_dienstlich:
            fahrer.telefon_dienstlich,

        email:
            fahrer.email,

        adresse:
            fahrer.adresse,

        plz:
            fahrer.plz,

        ort:
            fahrer.ort,

        qualifikationen:
            fahrer.qualifikationen,

        status:
            fahrer.status,
        standort:
            fahrer.standort,
        sortierung:
            fahrer.sortierung

    })
);
fahrerStammdaten.sort((a, b) => {
    const standortA =
        standortReihenfolge.indexOf(a.standort);

    const standortB =
        standortReihenfolge.indexOf(b.standort);

    const positionA =
        standortA === -1
            ? standortReihenfolge.length
            : standortA;

    const positionB =
        standortB === -1
            ? standortReihenfolge.length
            : standortB;

    if (positionA !== positionB) {
        return positionA - positionB;
    }

    return (
        (a.sortierung || 0) -
        (b.sortierung || 0)
    );
});
}
async function ladeAlleFahrer() {

    const { data, error } =
        await supabaseClient
            .from("Fahrer_Stammdaten")
            .select("*")
            .order("standort", { ascending: true })
            .order("sortierung", {
                ascending: true,
                nullsFirst: false
            });

    if (error) {
        console.log(error);
        return;
    }

    alleFahrer = data;
}
function fuelleStandorte() {

    const select =
        document.getElementById(
            "standortFilter"
        );

    select.innerHTML =
        "<option value='Alle'>Alle Standorte</option>";

    const standorte =
        [...new Set(
            fahrerStammdaten
                .map(
                    f =>
                        f.standort
                )
                .filter(Boolean)
        )];

    standorte.forEach(
        standort => {

            const option =
                document.createElement(
                    "option"
                );

            option.value =
                standort;

            option.textContent =
                standort;

            select.appendChild(
                option
            );

        }
    );

}
async function ladeAbwesenheitsarten() {

    const { data, error } =
        await supabaseClient
            .from("Abwesenheitsarten")
            .select("*");

    if (error) {

        console.log(error);

        return;

    }

    abwesenheitsarten =
        data;

}
function istDienstAktiv(dienstName, datum) {
    const dienst = dienste.find(
        d => d.bezeichnung === dienstName
    );

    if (!dienst) {
        return true;
    }

    if (
        dienst.status === "Inaktiv" &&
        dienst.inaktiv_ab &&
        datum >= dienst.inaktiv_ab
    ) {
        return false;
    }

    return true;
}
async function ladeDienste() {

    const dienstSelect =
        document.getElementById(
            "dienstInput"
        );

    dienstSelect.innerHTML = "";
const offene =
    offeneDiensteErmitteln().filter(
        d =>
            d.datum === aktuellesDatum
    );

const offeneGruppe =
    document.createElement(
        "optgroup"
    );

offeneGruppe.label =
    "🔴 Offene Dienste";
    offene.forEach(
    eintrag => {

        const option =
            document.createElement(
                "option"
            );

        option.value =
            eintrag.dienst;

        option.textContent =
            eintrag.dienst;

        offeneGruppe.appendChild(
            option
        );

    }
);

dienstSelect.appendChild(
    offeneGruppe
);
    const { data, error } =
       
        await supabaseClient
            .from("Dienste")
            .select("*")
            .order("bezeichnung");

    if (error) {

        console.log(error);
        return;
    }
     dienste =data;
const dienstGruppe =
    document.createElement(
        "optgroup"
    );

dienstGruppe.label =
    "📋 Reguläre Dienste";
data.filter(dienst =>
    istDienstAktiv(
        dienst.bezeichnung,
        aktuellesDatum
    )
).forEach(dienst => {

        const option =
            document.createElement(
                "option"
            );

        option.value =
            dienst.bezeichnung;

      option.textContent =
    dienst.status === "Reserve"
        ? "🟡 Reserve | " + dienst.bezeichnung
        : dienst.bezeichnung;

        dienstGruppe.appendChild(
            option
        );

    });
    dienstSelect.appendChild(
    dienstGruppe
);
}
async function ladeFahrzeuge() {

    const result =
        await supabaseClient
            .from("Fahrzeug_Stammdaten")
            .select("*");
 fahrzeugStammdaten = result.data;
const fahrzeugSelect =
    document.getElementById(
        "fahrzeugInput"
    );
fahrzeugSelect.innerHTML = "";
fahrzeugStammdaten
    .filter(
        fahrzeug =>
            fahrzeug.status ===
            "Aktiv"
    )
    .forEach(
    fahrzeug => {

     const option =
            document.createElement(
                "option"
            );
option.value = String(fahrzeug.interne_ID);
      option.textContent =
    (fahrzeug.kennzeichen || "-") +
    " | " +
    fahrzeug.interne_ID;

        fahrzeugSelect.appendChild(
            option
        );

    }
);
}
function fahrzeugAnlegen() {

    document.getElementById(
        "fahrzeugNeuOverlay"
    ).style.display = "flex";

}
function schliesseNeuesFahrzeug() {

    document.getElementById(
        "fahrzeugNeuOverlay"
    ).style.display = "none";

}
async function fahrzeugSpeichern() {

    const kennzeichen =
        document.getElementById(
            "neuKennzeichen"
        ).value.trim();

    const fahrzeugnummer =
        document.getElementById(
            "neuFahrzeugnummer"
        ).value.trim();

    const kategorie =
        document.getElementById(
            "neuKategorie"
        ).value.trim();
const standort =
        document.getElementById(
            "neuFahrzeugStandort"
        ).value.trim();
if (
    !kennzeichen ||
    !fahrzeugnummer ||
    !kategorie  ||
    !standort 
) {

    zeigeMeldung(
        "⚠️ Alle Felder ausfüllen"
    );

    return;
}

const { error } =
    await supabaseClient
        .from("Fahrzeug_Stammdaten")
        .insert([
            {
                kennzeichen:
                    kennzeichen,

                interne_ID:
                    fahrzeugnummer,

                kategorie:
                    kategorie,
                standort:
                    standort,

                status:
                    "Aktiv"
            }
        ]);

if (error) {

    console.log(error);

    zeigeMeldung(
        "❌ Fehler beim Speichern"
    );

    return;
}
 zeigeMeldung(
        "✅ Fahrzeug gespeichert"
    );

    document.getElementById(
        "neuKennzeichen"
    ).value = "";

    document.getElementById(
        "neuFahrzeugnummer"
    ).value = "";

    document.getElementById(
        "neuKategorie"
    ).value = "";
       document.getElementById(
        "neuFahrzeugStandort"
    ).value = "";

    schliesseNeuesFahrzeug();

}

async function fahrzeugStatusAendern() {
    await ladeFahrzeuge();
   
const select =
    document.getElementById(
        "fahrzeugStatusSelect"
    );

select.innerHTML = "";

    fahrzeugStammdaten.forEach(
    fahrzeug => {

        const option =
            document.createElement(
                "option"
            );

        option.value =
            fahrzeug.interne_ID;

      option.text =
    fahrzeug.kennzeichen +
    " | " +
    fahrzeug.interne_ID +
    " | " +
    (fahrzeug.status || "Unbekannt");

        select.appendChild(
            option
        );

    }
);
    document.getElementById(
        "fahrzeugStatusOverlay"
    ).style.display = "flex";

}
function schliesseFahrzeugStatus() {

    document.getElementById(
        "fahrzeugStatusOverlay"
    ).style.display = "none";

}
async function fahrzeugStatusSpeichern() {

    const fahrzeugID =
        document.getElementById(
            "fahrzeugStatusSelect"
        ).value;

    const neuerStatus =
        document.getElementById(
            "fahrzeugStatusNeu"
        ).value;
     const statusDatum =
        document.getElementById(
            "fahrzeugStatusDatum").value;

    const {data, error } =
        await supabaseClient
            .from("Fahrzeug_Stammdaten")
            .update({
                status: neuerStatus,
     aktiv_ab:
        neuerStatus === "Aktiv"
            ? statusDatum
            : null,

    inaktiv_ab:
        neuerStatus === "Inaktiv"
            ? statusDatum
            : null,
    werkstatt_ab:
        neuerStatus === "Werkstatt"
            ? statusDatum
            : null,
 ausgeschieden_seit:
        neuerStatus === "Ausgeschieden"
            ? statusDatum
            : null
})
      .eq(
    "interne_ID",
    fahrzeugID
)
.select("interne_ID, status");  

    if (error) {

        console.log(error);

        zeigeMeldung(
            "❌ Fehler"
        );

        return;

    }


await ladeFahrzeuge();

await fahrzeugStatusAendern();

document.getElementById("fahrzeugStatusSelect").value =
    fahrzeugID;

zeigeMeldung("✅ Fahrzeugstatus geändert");
}
function dienstStatusAendern() {

    const select =
        document.getElementById(
            "dienstStatusSelect"
        );

    select.innerHTML = "";

    dienste.forEach(
        dienst => {

            const option =
                document.createElement(
                    "option"
                );

            option.value =
                dienst.bezeichnung;

          option.textContent =
    dienst.bezeichnung +
    " | " +
    (dienst.status || "Unbekannt");

            select.appendChild(
                option
            );

        }
    );

    document.getElementById(
        "dienstStatusOverlay"
    ).style.display = "flex";

}
function schliesseDienstStatus() {

    document.getElementById(
        "dienstStatusOverlay"
    ).style.display = "none";

}
async function dienstStatusSpeichern() {

const dienst =
    document.getElementById(
        "dienstStatusSelect"
    ).value;
const neuerStatus =
    document.getElementById(
        "dienstStatusNeu"
    ).value;

const statusDatum =
    document.getElementById(
        "dienstStatusDatum"
    ).value;

const test =
    await supabaseClient
        .from("Dienste")
        .select("*")
        .eq(
            "bezeichnung",
            dienst
        );

const { data, error } =
    await supabaseClient
        .from("Dienste")
        .update({

            status:
                neuerStatus,

            aktiv_ab:
                neuerStatus === "Aktiv"
                    ? statusDatum
                    : null,

            inaktiv_ab:
                neuerStatus === "Inaktiv"
                    ? statusDatum
                    : null

        })
        .eq(
            "bezeichnung",
            dienst
        )
        .select();

await ladeDienste();

document.getElementById(
    "dienstStatusDatum"
).value = "";

document.getElementById(
    "dienstStatusSelect"
).selectedIndex = 0;

schliesseDienstStatus();

zeigeMeldung(
    "✅ Status geändert"
);
}
async function ladeStandorte(selectId = "neuStandort") {
    const select =
        document.getElementById(selectId);

    select.innerHTML =
        '<option value="">Standort auswählen</option>';

    const { data, error } =
        await supabaseClient
            .from("Standorte")
            .select("name")
            .eq("aktiv", true)
            .order("name");

    if (error) {
        console.log(error);
        return false;
    }

    data.forEach(standort => {
        const option =
            document.createElement("option");

        option.value = standort.name;
        option.textContent = standort.name;

        select.appendChild(option);
    });

    return true;
}

async function dienstAnlegen() {
    const erfolgreich = await ladeStandorte();

    if (erfolgreich) {
        document.getElementById(
            "dienstNeuOverlay"
        ).style.display = "flex";
    }
}

function schliesseNeuenDienst() {
    document.getElementById(
        "dienstNeuOverlay"
    ).style.display = "none";
}

async function dienstSpeichern() {
    const bezeichnung =
        document.getElementById("neuBezeichnung").value.trim();

    const standort =
        document.getElementById("neuStandort").value;

    const art =
        document.getElementById("neuArt").value;

    if (!bezeichnung || !standort || !art) {
        zeigeMeldung("⚠️ Alle Felder ausfüllen");
        return;
    }

    const dienstVorhanden =
        dienste.find(d =>
            d.bezeichnung
                ?.toLowerCase()
                .replace(/\s+/g, " ")
                .trim() ===
            bezeichnung
                .toLowerCase()
                .replace(/\s+/g, " ")
                .trim()
        );

    if (dienstVorhanden) {
        zeigeMeldung("❌ Dienst existiert bereits");
        return;
    }

    const { error } =
        await supabaseClient
            .from("Dienste")
            .insert([{
                bezeichnung: bezeichnung,
                standort: standort,
                art: art,
                status: "Aktiv"
            }]);

    if (error) {
        console.error(error);
        zeigeMeldung("❌ Fehler beim Speichern");
        return;
    }

    document.getElementById("neuBezeichnung").value = "";
    document.getElementById("neuStandort").selectedIndex = 0;
    document.getElementById("neuArt").selectedIndex = 0;

    await ladeDienste();
    schliesseNeuenDienst();
    zeigeMeldung("✅ Dienst gespeichert");
}
function fehlzeitErfassen() {

    const fahrerSelect =
        document.getElementById(
            "fehlzeitFahrer"
        );

    const artSelect =
        document.getElementById(
            "fehlzeitArt"
        );

   fahrerSelect.innerHTML = "";
artSelect.innerHTML = "";

fahrerStammdaten.forEach(
    fahrer => {

        const option =
            document.createElement(
                "option"
            );

        option.value =
            fahrer.name;

        option.textContent =
            fahrer.name;

        fahrerSelect.appendChild(
            option
        );

    }
);

    abwesenheitsarten.forEach(
        art => {

     const option =
    document.createElement(
        "option"
    );

option.value =
 art.bezeichnung;

option.textContent =
   art.bezeichnung;

artSelect.appendChild(
    option
);     

        }
);

    document.getElementById(
        "fehlzeitOverlay"
    ).style.display = "flex";


}
function schliesseFehlzeit() {

    document.getElementById(
        "fehlzeitOverlay"
    ).style.display = "none";

}
async function fehlzeitSpeichern() {

    const fahrer =
        document.getElementById(
            "fehlzeitFahrer"
        ).value;

    const von =
        document.getElementById(
            "fehlzeitVon"
        ).value;

    const bis =
        document.getElementById(
            "fehlzeitBis"
        ).value;

    const art =
        document.getElementById(
            "fehlzeitArt"
        ).value;

    const bemerkung =
        document.getElementById(
            "fehlzeitBemerkung"
        ).value.trim();

    if (
        !fahrer ||
        !von ||
        !bis ||
        !art
    ) {

        zeigeMeldung(
            "⚠️ Alle Pflichtfelder ausfüllen"
        );

        return;

    }
const konflikt =
    fehlzeiten.find(
        f =>

            f.fahrer === fahrer &&

            (
                new Date(von) <=
                new Date(f.bis)
            ) &&

            (
                new Date(bis) >=
                new Date(f.von)
            )
    );

if (konflikt) {

    zeigeMeldung(
        "❌ Für diesen Fahrer existiert bereits eine Fehlzeit im gewählten Zeitraum"
    );

    return;

}
    const tage =
        Math.floor(
            (
                new Date(bis) -
                new Date(von)
            ) / 86400000
        ) + 1;
const betroffeneDienste = [];

const tag = new Date(von + "T00:00:00");
const letzterTag = new Date(bis + "T00:00:00");

while (tag <= letzterTag) {

    const datum =
        tag.getFullYear() + "-" +
        String(tag.getMonth() + 1).padStart(2, "0") + "-" +
        String(tag.getDate()).padStart(2, "0");

    const wochentag = [
        "Sonntag", "Montag", "Dienstag",
        "Mittwoch", "Donnerstag",
        "Freitag", "Samstag"
    ][tag.getDay()];

    const eintrag = plan[getKey(fahrer, datum)];

    const matrix = wochenmatrix.find(
        w =>
            w.fahrer === fahrer &&
            w.wochentag === wochentag
    );

    let dienst = "";

    if (eintrag) {
        if (eintrag.art === "Dienst") {
            dienst = eintrag.dienst || "";
        }
    } else {
        dienst = matrix?.dienst || "";
    }

    if (dienst) {
        betroffeneDienste.push(
            datum + " | " + dienst
        );
    }

    tag.setDate(tag.getDate() + 1);
}

const bisherigeEinteilung =
    betroffeneDienste.length > 0
        ? betroffeneDienste.join("<br>")
        : "Keine Dienste betroffen";

bestaetigeDplAenderung(
    fahrer,
    von + " bis " + bis,
    bisherigeEinteilung,
    art,
    async function () {
    const { error } =
        await supabaseClient
            .from("Fehlzeiten_Log")
            .insert([
                {
                    fahrer:
                        fahrer,

                    von:
                        von,

                    bis:
                        bis,

                    art:
                        art,

                    tage:
                        tage,

                    bemerkung:
                        bemerkung,

                    erstellt_am:
                        new Date()
                            .toISOString()
                            .split("T")[0]
                }
            ]);

    if (error) {

        console.log(error);

        zeigeMeldung(
            "❌ Fehler beim Speichern"
        );

        return;

    }

    document.getElementById(
        "fehlzeitVon"
    ).value = "";

    document.getElementById(
        "fehlzeitBis"
    ).value = "";

    document.getElementById(
        "fehlzeitBemerkung"
    ).value = "";
await ladeFehlzeiten();

ladePlan();
    schliesseFehlzeit();

    zeigeMeldung(
        "✅ Fehlzeit gespeichert"
    );

    }
);
}
async function fehlzeitLoeschen(id) {

    const fehlzeit = fehlzeiten.find(
        f => String(f.id) === String(id)
    );

    if (!fehlzeit) {
        zeigeMeldung("Fehlzeit nicht gefunden");
        return;
    }

   bestaetigeDplAenderung(
        fehlzeit.fahrer,
        fehlzeit.von + " bis " + fehlzeit.bis,
        fehlzeit.art,
        "Fehlzeit aufheben",

        async function () {

            const { data, error } = await supabaseClient
                .from("Fehlzeiten_Log")
                .update({
                    status: "Aufgehoben"
                })
                .eq("id", id)
                .eq("status", "Aktiv")
                .select("id");

            if (error) {
                console.error(error);
                zeigeMeldung(
                    "❌ Fehlzeit konnte nicht aufgehoben werden"
                );
                return;
            }

            if (!data || data.length === 0) {
                zeigeMeldung(
                    "❌ Keine aktive Fehlzeit gefunden"
                );
                return;
            }

            await ladePlanung();
            await ladeFehlzeiten();

            ladePlan();

            aktuelleAbwesenheiten();

            zeigeMeldung(
                "✅ Fehlzeit aufgehoben"
            );
        }
    );
}
async function ladeFehlzeiten() {

    const { data, error } =
        await supabaseClient
            .from("Fehlzeiten_Log")
            .select("*")
            .eq("status", "Aktiv");

    if (error) {
        console.log(error);
        fehlzeiten = [];
        return;
    }

    fehlzeiten = data || [];
}
function aktuellAbwesendeAnzeigen() {

    const container =
        document.getElementById(
            "aktuellAbwesend"
        );

    if (!container) return;

    container.innerHTML = "";

    const heute =
        new Date();

    fehlzeiten.forEach(
        eintrag => {

            const von =
                new Date(
                    eintrag.von
                );

            const bis =
                new Date(
                    eintrag.bis
                );

            if (
                heute >= von &&
                heute <= bis
            ) {

                container.innerHTML +=

                    "<div class='offen'>" +

                    "<b>" +
                    eintrag.fahrer +
                    "</b><br>" +

                    eintrag.art +
                    "<br>" +

                    eintrag.von +
                    " bis " +
                    eintrag.bis +

                    "</div>";

            }

        }
    );

}
function schliesseAktuellAbwesend() {

    document.getElementById(
        "aktuellAbwesendOverlay"
    ).style.display = "none";

}
function aktuelleAbwesenheiten() {
    const container =
        document.getElementById("aktuellAbwesendListe");

    container.innerHTML = "";

    const heute = new Date();
    const heuteText =
        `${heute.getFullYear()}-` +
        `${String(heute.getMonth() + 1).padStart(2, "0")}-` +
        `${String(heute.getDate()).padStart(2, "0")}`;

    const aktiveFehlzeiten =
        fehlzeiten.filter(eintrag => eintrag.bis >= heuteText);

    if (aktiveFehlzeiten.length === 0) {
        container.textContent =
            "Derzeit keine aktiven Abwesenheiten.";
    } else {
        aktiveFehlzeiten.forEach(eintrag => {
            const karte = document.createElement("div");
            karte.className = "offen";
            karte.style.display = "flex";
            karte.style.flexDirection = "column";
            karte.style.gap = "8px";

            const kopf = document.createElement("div");
            kopf.style.display = "flex";
            kopf.style.justifyContent = "space-between";
            kopf.style.alignItems = "center";
            kopf.style.gap = "12px";

            const fahrer = document.createElement("strong");
            fahrer.textContent = eintrag.fahrer;

            const loeschenButton =
                document.createElement("button");

            loeschenButton.type = "button";
            loeschenButton.textContent = "Löschen";
            loeschenButton.addEventListener("click", () => {
                fehlzeitLoeschen(eintrag.id);
            });

            const details = document.createElement("div");
            details.textContent =
                `${eintrag.art} · ${eintrag.von} bis ${eintrag.bis}`;

            kopf.appendChild(fahrer);
            kopf.appendChild(loeschenButton);
            karte.appendChild(kopf);
            karte.appendChild(details);
            container.appendChild(karte);
        });
    }

    document.getElementById(
        "aktuellAbwesendOverlay"
    ).style.display = "flex";
}
function starteRealtime() {

    supabaseClient
        .channel(
            "planung-realtime"
        )
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public"
            },
            async () => {

                await ladePlanung();
                await ladeFehlzeiten();
                await ladeFahrzeuge();
                await ladeGespeicherteOffeneDienste();
                await ladeAktiveDienstteilungen();
                ladePlan();

            }
        )
        .subscribe();

}
function dienstteilungOeffnen() {

    const fahrer1 =
        document.getElementById("teilungFahrer1");

    const fahrer2 =
        document.getElementById("teilungFahrer2");

    fahrer1.innerHTML = "";
    fahrer2.innerHTML = "";

    [fahrer1, fahrer2].forEach(select => {

        const leer = document.createElement("option");
        leer.value = "";
        leer.textContent = "Fahrer auswählen";
        select.appendChild(leer);

        fahrerStammdaten.forEach(fahrer => {

            const option = document.createElement("option");
            option.value = fahrer.name;
            option.textContent = fahrer.name;

            select.appendChild(option);
        });
    });
const fahrzeug1 =
    document.getElementById("teilungFahrzeug1");

const fahrzeug2 =
    document.getElementById("teilungFahrzeug2");

[fahrzeug1, fahrzeug2].forEach(select => {

    select.innerHTML = "";

    const leer = document.createElement("option");
    leer.value = "";
    leer.textContent = "Fahrzeug auswählen";
    select.appendChild(leer);

    fahrzeugStammdaten.forEach(fahrzeug => {

        const option = document.createElement("option");

        option.value = fahrzeug.interne_ID;

        option.textContent =
            fahrzeug.kennzeichen +
            " - " +
            fahrzeug.interne_ID;

        select.appendChild(option);
    });
});
    const dienstSelect =
    document.getElementById("teilungDienst");

dienstSelect.innerHTML = "";

const leerDienst = document.createElement("option");
leerDienst.value = "";
leerDienst.textContent = "Dienst auswählen";
dienstSelect.appendChild(leerDienst);

dienste.forEach(dienst => {

    const option = document.createElement("option");

    option.value = dienst.bezeichnung;
    option.textContent = dienst.bezeichnung;

    dienstSelect.appendChild(option);
});

if (dragDropDaten?.dienst) {

    const dienstVorhanden = Array.from(
        dienstSelect.options
    ).some(option =>
        option.value === dragDropDaten.dienst
    );

    if (!dienstVorhanden) {
        const option = document.createElement("option");
        option.value = dragDropDaten.dienst;
        option.textContent = dragDropDaten.dienst;
        dienstSelect.appendChild(option);
    }

    dienstSelect.value = dragDropDaten.dienst;
}
    if (dragDropDaten?.fahrer) {
    fahrer1.value = dragDropDaten.fahrer;
}
    document.getElementById("dienstteilungOverlay")
        .style.display = "flex";
}

async function dienstteilungSchliessen() {
    document.getElementById("dienstteilungOverlay")
        .style.display = "none";

       await teilungSperrenFreigeben();

    if (dragDropDaten) {
        await dragDropAbbrechen();
    }
}

async function teilungSperrenSetzen(fahrer1, fahrer2, datum) {
    const zellen = [
        { fahrer: fahrer1, datum },
        { fahrer: fahrer2, datum }
    ].sort((a, b) => a.fahrer.localeCompare(b.fahrer));

    for (const zelle of zellen) {
        const bereitsGesperrt = teilungSperren.some(
            s => s.fahrer === zelle.fahrer &&
                 s.datum === zelle.datum
        );

        if (bereitsGesperrt) continue;

        const { data, error } = await supabaseClient.rpc(
            "dpl_zelle_sperren",
            {
                p_fahrer: zelle.fahrer,
                p_datum: zelle.datum
            }
        );

        if (error || data !== true) {
            await teilungSperrenFreigeben();
            zeigeMeldung(
                "🔒 Mindestens eine Fahrerzelle ist gesperrt"
            );
            return false;
        }

        teilungSperren.push(zelle);
    }

    starteTeilungSperrVerlaengerung();
    return true;
}
function teilungInfoUmschalten() {

    const bereich =
        document.getElementById("teilungInfoBereich");

    if (!bereich) return;

    bereich.style.display =
        bereich.style.display === "none"
            ? "block"
            : "none";
}
function teilungTeilInfoUmschalten(teil) {

    const bereich = document.getElementById(
        "teilungInfoBereich" + teil
    );

    if (!bereich) return;

    bereich.style.display =
        bereich.style.display === "none"
            ? "block"
            : "none";
}
async function dienstteilungSpeichern() {

    const datum =
        document.getElementById("teilungDatum").value;

    const dienst =
        document.getElementById("teilungDienst").value;

    const fahrer1 =
        document.getElementById("teilungFahrer1").value;

    const fahrer2 =
        document.getElementById("teilungFahrer2").value;

    const fahrzeug1 =
        document.getElementById("teilungFahrzeug1").value;

    const fahrzeug2 =
        document.getElementById("teilungFahrzeug2").value;

    const info =
        document.getElementById("teilungInfo").value.trim();
    const info1 =
    document.getElementById("teilungInfo1").value.trim();

const info2 =
    document.getElementById("teilungInfo2").value.trim();

    if (!datum || !dienst || !fahrer1 || !fahrer2) {
        zeigeMeldung("⚠️ Bitte Dienst und beide Fahrer auswählen");
        return;
    }

    if (fahrer1 === fahrer2) {
        zeigeMeldung("⚠️ Bitte zwei unterschiedliche Fahrer auswählen");
        return;
    }
    const sperrenErfolgreich =
    await teilungSperrenSetzen(fahrer1, fahrer2, datum);

if (!sperrenErfolgreich) {
    return;
}
    document.getElementById("dienstteilungOverlay")
    .style.display = "none";
    teilungBestaetigungOffen = true;
bestaetigeDplAenderung(

    fahrer1 + " / " + fahrer2,
    datum,
  "Dienst: " + dienst,

"Dienstteilung: " + dienst + "<br><br>" +
"Teil 1: " + fahrer1 + "<br>" +
"Fahrzeug: " + (fahrzeug1 || "-") + "<br><br>" +
"Teil 2: " + fahrer2 + "<br>" +
"Fahrzeug: " + (fahrzeug2 || "-"),
    async function () {
        teilungBestaetigungOffen = false;
        try {
            const { data, error } = await supabaseClient.rpc(
                "dpl_dienstteilung_speichern",
                {
                    p_datum: datum,
                    p_dienst: dienst,
                    p_fahrer1: fahrer1,
                    p_fahrer2: fahrer2,
                    p_fahrzeug1: fahrzeug1,
                    p_fahrzeug2: fahrzeug2,
                    p_info: info,
                    p_info1: info1,
                    p_info2: info2
                }
            );

            if (error) throw error;

            zeigeMeldung("✅ Dienstteilung gespeichert");

            await ladeAktiveDienstteilungen();
            ladePlan();

            await dienstteilungSchliessen();

        } catch (error) {
            console.error(error);
            zeigeMeldung("❌ Dienstteilung konnte nicht gespeichert werden");

        } finally {
            await teilungSperrenFreigeben();
        }
    }
);
    
}
