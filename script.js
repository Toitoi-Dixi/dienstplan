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
function findeDienstKonflikt(
    dienst,
    datum,
    aktuellerFahrer
) {

    for (const key in plan) {

        const eintrag = plan[key];

        const trenner = key.lastIndexOf("_");

        const fahrer = key.slice(0, trenner);

        const planDatum = key.slice(trenner + 1);

        if (
            fahrer !== aktuellerFahrer &&
            planDatum === datum &&
            eintrag.art === "Dienst" &&
            eintrag.dienst === dienst
        ) {
            return fahrer;
        }
    }

    return null;
}
function istDienstVerplant(
    dienst,
    datum
) {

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

function konfliktAbbrechen() {

    document.getElementById(
        "konfliktOverlay"
    ).style.display = "none";

    konfliktCallback = null;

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
urspruenglicherPlanStand = {
    id: plan[k]?.id || null,
    updated_at: plan[k]?.updated_at || null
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
        (alterEintrag?.art || "Leer") +
        " | " +
        (alterEintrag?.dienst || "") +
        " | Fahrzeug: " +
        (alterEintrag?.fahrzeug || "");

    const neuerWert =
        art +
        " | " +
        dienst +
        " | Fahrzeug: " +
        fahrzeug;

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
function dienstAblegen(event, fahrer, datum) {

    event.preventDefault();
    event.stopPropagation();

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

let bestehenderDienst = "";

if (planEintrag) {

    if (planEintrag.art === "Dienst") {
        bestehenderDienst = planEintrag.dienst || "";
    }

} else {

    bestehenderDienst = matrixEintrag?.dienst || "";

}

console.log("Bestehender Dienst:", bestehenderDienst);
 if (bestehenderDienst) {

    dragDropDaten = {
        fahrer: fahrer,
        datum: datum,
        dienst: daten.dienst,
        bisherigerDienst: bestehenderDienst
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
    console.log("Drag & Drop erkannt:", {
        fahrer: fahrer,
        datum: datum,
        dienst: daten.dienst
    });

    zeigeMeldung(
        "Dienst erkannt: " + daten.dienst
    );
}
function dragDropAbbrechen() {

    document.getElementById("dragDropOverlay")
        .style.display = "none";

    dragDropDaten = null;

}
function dragDropErsetzen() {

    if (!dragDropDaten) {
        return;
    }
const neuesFahrzeug =
    document.getElementById("dragDropFahrzeug").value;

console.log("Ausgewähltes Fahrzeug:", neuesFahrzeug);
    console.log("Dienst ersetzen:", {
        fahrer: dragDropDaten.fahrer,
        datum: dragDropDaten.datum,
        alterDienst: dragDropDaten.bisherigerDienst,
        neuerDienst: dragDropDaten.dienst
    });

    zeigeMeldung(
        "Dienst ersetzen vorbereitet"
    );

    dragDropAbbrechen();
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
    tag.getDate() +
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

if (
    planEintrag?.art === "Leer"
) {
    daten = {
        art: "",
        dienst: "",
        fahrzeug: ""
    };
}
else if (
    planEintrag?.art === "Frei"
) {
    daten = {
        art: "Frei",
        dienst: "",
        fahrzeug: ""
    };
}
else if (
    abwesenheit &&
    daten.art === "Dienst"
) {
    daten = {
        art: abwesenheit.art,
        dienst: daten.dienst,
        fahrzeug: daten.fahrzeug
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
    "⚠ Werkstatt" +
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
                daten.fahrzeug;

        }

    }

}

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
    " onclick=\"zelleBearbeiten('" +
    fahrer.name +
    "','" +
    datum +
    "')\">" +

                "<div class='dienst'>" +
                text1 +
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

    wochenmatrix = data;
 

    if (error) {

        console.log(error);
        return;
    }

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
    data.forEach(dienst => {

        const option =
            document.createElement(
                "option"
            );

        option.value =
            dienst.bezeichnung;

        option.textContent =
            dienst.bezeichnung;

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

        option.value =
            fahrzeug.interne_ID;

        option.textContent =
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
            " - " +
            fahrzeug.interne_ID;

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

    const { error } =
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
            );

    if (error) {

        console.log(error);

        zeigeMeldung(
            "❌ Fehler"
        );

        return;

    }


await ladeFahrzeuge();

    zeigeMeldung(
        "✅ Status geändert"
    );

    schliesseFahrzeugStatus();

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
                dienst.bezeichnung;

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

                ladePlan();

            }
        )
        .subscribe();

}
