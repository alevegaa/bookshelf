using System;
using System.IO;
using System.Speech.Synthesis;
using System.Text;

// A single short, plain-text utterance. Do not select the default audio device,
// create audio files, or parse markup from an untrusted book.
internal static class BookShelfSpeech
{
    private static int Main()
    {
        try
        {
            using (var input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false, true)))
            using (var voice = new SpeechSynthesizer())
            using (var output = new MemoryStream())
            {
                string name = input.ReadLine() ?? "";
                string language = input.ReadLine() ?? "";
                string text = input.ReadToEnd();
                if (text.Length == 0 || text.Length > 200) return 2;
                voice.SetOutputToWaveStream(output);
                VoiceInfo best = null;
                int score = -1;
                foreach (var installed in voice.GetInstalledVoices())
                {
                    if (!installed.Enabled) continue;
                    var info = installed.VoiceInfo;
                    string shortName = info.Name.Replace(" Desktop", "");
                    int rank = name.Equals(info.Name, StringComparison.OrdinalIgnoreCase) ? 4 :
                        name.StartsWith(shortName + " ", StringComparison.OrdinalIgnoreCase) ? 3 :
                        language.Equals(info.Culture.Name, StringComparison.OrdinalIgnoreCase) ? 2 :
                        language.Split('-')[0].Equals(info.Culture.TwoLetterISOLanguageName, StringComparison.OrdinalIgnoreCase) ? 1 : 0;
                    if (rank > score) { score = rank; best = info; }
                }
                if (best == null) return 3;
                voice.SelectVoice(best.Name);
                voice.Speak(text);
                voice.SetOutputToNull();
                var wav = output.ToArray();
                if (wav.Length < 45 || wav.Length > 6 * 1024 * 1024) return 4;
                using (var stdout = Console.OpenStandardOutput()) stdout.Write(wav, 0, wav.Length);
                return 0;
            }
        }
        catch (Exception error)
        {
            Console.Error.WriteLine(error.GetType().Name);
            return 1;
        }
    }
}
