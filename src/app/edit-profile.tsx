import { router } from 'expo-router';
import { Award, Palette } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';
import { PhotoPreview, squareAvatar } from '../components/PhotoPreview';
import { Sheet } from '../components/Sheet';
import { Avatar, Button, Chip, Header, Input, Screen, T, Wrap } from '../components/ui';
import { Picked, pickMedia, upload } from '../data/social';
import { CITIES, ROLES, STACKS } from '../data/seed';
import { useMe, useStore } from '../data/store';

export default function EditProfile() {
  const { actions, mode, showToast } = useStore();
  const [photoMenu, setPhotoMenu] = useState(false);
  const [preview, setPreview] = useState<Picked | null>(null);
  // Pick (camera or gallery) -> our own round preview -> upload only when the member taps "Upload".
  const pickPhoto = async (camera: boolean) => {
    setPhotoMenu(false);
    if (mode !== 'cloud') return showToast('Profile photos need a real account.');
    try {
      const [f] = await pickMedia({ video: false, camera });
      if (!f) return;
      setPreview(await squareAvatar(f));
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
    }
  };
  const uploadPhoto = async (f: Picked) => {
    try {
      const path = await upload(me.id, 'avatar', f);
      actions.updateMe({ avatarPath: path });
      setPreview(null);
      showToast('Profile photo updated.');
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
    }
  };
  const removePhoto = () => {
    if (mode !== 'cloud') return;
    actions.updateMe({ avatarPath: null });
  };
  const me = useMe();
  const [name, setName] = useState(me.name);
  const [bio, setBio] = useState(me.bio);
  const [role, setRole] = useState(me.role);
  const [stack, setStack] = useState(me.stack);
  const [city, setCity] = useState(me.city);
  const [otherCity, setOtherCity] = useState(CITIES.includes(me.city) ? '' : me.city);
  const [college, setCollege] = useState(me.college);
  const [github, setGithub] = useState(me.links.github ?? '');
  const [linkedin, setLinkedin] = useState(me.links.linkedin ?? '');
  const [site, setSite] = useState(me.links.site ?? '');
  const [leetcode, setLeetcode] = useState(me.links.leetcode ?? '');

  const save = () => {
    actions.updateMe({
      name: name.trim() || me.name,
      bio: bio.trim(),
      role,
      stack,
      city: (otherCity.trim() || city).slice(0, 40),
      college: college.trim(),
      links: { github: github.trim() || undefined, linkedin: linkedin.trim() || undefined, site: site.trim() || undefined, leetcode: leetcode.trim() || undefined },
    });
    router.back();
  };

  return (
    <Screen>
      <Header title="Edit profile" back />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 8 }}>
        <Avatar name={me.name} userId={me.id} size={72} />
        <View style={{ gap: 8 }}>
          <Button title={me.avatarPath ? 'Change photo' : 'Add a profile photo'} small onPress={() => setPhotoMenu(true)} />
          {me.avatarPath ? <Button title="Remove photo" small variant="secondary" onPress={removePhoto} /> : null}
        </View>
      </View>
      <Input label="Name" value={name} onChangeText={setName} />
      <Input label="Bio" value={bio} onChangeText={setBio} multiline placeholder="What are you building, what are you looking for?" style={{ minHeight: 80, textAlignVertical: 'top' }} />
      <T variant="label">Role</T>
      <Wrap>
        {ROLES.map((r) => (
          <Chip key={r} label={r} selected={role === r} onPress={() => setRole(r)} />
        ))}
      </Wrap>
      <T variant="label">Skills</T>
      <Wrap>
        {STACKS.map((s) => (
          <Chip key={s} label={s} selected={stack.includes(s)} onPress={() => setStack(stack.includes(s) ? stack.filter((x) => x !== s) : [...stack, s])} />
        ))}
      </Wrap>
      <T variant="label">City</T>
      <Wrap>
        {CITIES.map((c) => (
          <Chip key={c} label={c} selected={!otherCity.trim() && city === c} onPress={() => { setCity(c); setOtherCity(''); }} />
        ))}
      </Wrap>
      <Input label="Not listed? Type your city" value={otherCity} onChangeText={setOtherCity} placeholder="e.g. Madurai" maxLength={40} autoCapitalize="words" />
      <Input label="College" value={college} onChangeText={setCollege} />
      <Input label="GitHub" value={github} onChangeText={setGithub} autoCapitalize="none" placeholder="github.com/you" />
      <Input label="LeetCode" value={leetcode} onChangeText={setLeetcode} autoCapitalize="none" placeholder="leetcode.com/u/you" />
      <Input label="LinkedIn" value={linkedin} onChangeText={setLinkedin} autoCapitalize="none" placeholder="linkedin.com/in/you" />
      <Input label="Website" value={site} onChangeText={setSite} autoCapitalize="none" placeholder="you.dev" />
      <Button title="Save" onPress={save} disabled={stack.length === 0} />
      <T variant="label">Cover, frame, banner and title</T>
      <T variant="muted">Earned with streaks, badges, ranks and roles. Titles can&apos;t be typed in, so nobody can pretend to be a mentor or the Shipyard team.</T>
      <Button title="Customize your look" variant="secondary" icon={Palette} onPress={() => router.push('/customize')} />
      <Button title="See your badges" variant="ghost" icon={Award} onPress={() => router.push('/badges')} />
      <Sheet
        visible={photoMenu}
        onClose={() => setPhotoMenu(false)}
        title="Profile photo"
        options={[
          { label: 'Take a photo', onPress: () => pickPhoto(true) },
          { label: 'Choose from gallery', onPress: () => pickPhoto(false) },
        ]}
      />
      <PhotoPreview file={preview} onUpload={uploadPhoto} onPickAgain={() => { setPreview(null); setPhotoMenu(true); }} onCancel={() => setPreview(null)} />
    </Screen>
  );
}
