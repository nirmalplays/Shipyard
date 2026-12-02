import { router } from 'expo-router';
import { Award, Palette } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Avatar, Button, Chip, Header, Input, Screen, T, Wrap } from '../components/ui';
import { pickMedia, upload } from '../data/social';
import { CITIES, ROLES, STACKS } from '../data/seed';
import { useMe, useStore } from '../data/store';

export default function EditProfile() {
  const { actions, mode, showToast } = useStore();
  const [photoBusy, setPhotoBusy] = useState(false);
  const changePhoto = async (remove = false) => {
    if (mode !== 'cloud') return showToast('Profile photos need a real account.');
    try {
      if (remove) return actions.updateMe({ avatarPath: null });
      const [f] = await pickMedia({ video: false, square: true });
      if (!f) return;
      setPhotoBusy(true);
      const path = await upload(me.id, 'avatar', f);
      actions.updateMe({ avatarPath: path });
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
    } finally {
      setPhotoBusy(false);
    }
  };
  const me = useMe();
  const [name, setName] = useState(me.name);
  const [bio, setBio] = useState(me.bio);
  const [role, setRole] = useState(me.role);
  const [stack, setStack] = useState(me.stack);
  const [city, setCity] = useState(me.city);
  const [college, setCollege] = useState(me.college);
  const [github, setGithub] = useState(me.links.github ?? '');
  const [linkedin, setLinkedin] = useState(me.links.linkedin ?? '');
  const [site, setSite] = useState(me.links.site ?? '');

  const save = () => {
    actions.updateMe({
      name: name.trim() || me.name,
      bio: bio.trim(),
      role,
      stack,
      city,
      college: college.trim(),
      links: { github: github.trim() || undefined, linkedin: linkedin.trim() || undefined, site: site.trim() || undefined },
    });
    router.back();
  };

  return (
    <Screen>
      <Header title="Edit profile" back />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 8 }}>
        <Avatar name={me.name} userId={me.id} size={72} />
        <View style={{ gap: 8 }}>
          <Button title={me.avatarPath ? 'Change photo' : 'Add a profile photo'} small loading={photoBusy} onPress={() => changePhoto()} />
          {me.avatarPath ? <Button title="Remove photo" small variant="secondary" onPress={() => changePhoto(true)} /> : null}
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
          <Chip key={c} label={c} selected={city === c} onPress={() => setCity(c)} />
        ))}
      </Wrap>
      <Input label="College" value={college} onChangeText={setCollege} />
      <Input label="GitHub" value={github} onChangeText={setGithub} autoCapitalize="none" placeholder="github.com/you" />
      <Input label="LinkedIn" value={linkedin} onChangeText={setLinkedin} autoCapitalize="none" placeholder="linkedin.com/in/you" />
      <Input label="Website" value={site} onChangeText={setSite} autoCapitalize="none" placeholder="you.dev" />
      <Button title="Save" onPress={save} disabled={stack.length === 0} />
      <T variant="label">Cover, frame, banner and title</T>
      <T variant="muted">Earned with streaks, badges, ranks and roles. Titles can&apos;t be typed in, so nobody can pretend to be a mentor or the Shipyard team.</T>
      <Button title="Customize your look" variant="secondary" icon={Palette} onPress={() => router.push('/customize')} />
      <Button title="See your badges" variant="ghost" icon={Award} onPress={() => router.push('/badges')} />
    </Screen>
  );
}
